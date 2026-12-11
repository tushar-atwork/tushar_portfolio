import "server-only";
import { isSameOrigin } from "../auth/request-guards.ts";
import { saveContactMessage } from "../data/contact.ts";
import { parseEnvSubset } from "../env.ts";
import { captureException } from "../monitoring.ts";
import { getClientIp } from "../client-ip.ts";
import { checkIpRateLimit, hashIdentifier, rateLimitResponse, type LimiterDeps } from "../rate-limit/limiter.ts";
import { contactRequestSchema, sendRequestSchema } from "./schema.ts";
import { signConfirmToken, verifyConfirmToken, CONFIRM_TTL_SEC } from "./token.ts";

/**
 * Public contact endpoints. Pipeline (each step fails closed):
 *   same-origin -> JSON size cap -> IP rate limit (MongoDB) -> validation -> honeypot -> token.
 * Nothing here ever echoes stored data back, and errors never include internals.
 */
const MAX_BODY_BYTES = 16_000;
const H = { "Cache-Control": "no-store" } as const;
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: H });

export type ContactDeps = { limiter?: LimiterDeps; now?: Date; secrets?: { SESSION_SECRET: string; IP_HASH_SECRET: string } };

async function readBody(request: Request): Promise<{ ok: true; body: unknown } | { ok: false; response: Response }> {
  if (!isSameOrigin(request.headers, new URL(request.url).host)) return { ok: false, response: json({ error: "forbidden_origin" }, 403) };
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) {
    return { ok: false, response: json({ error: "unsupported_media_type" }, 415) };
  }
  if (Number(request.headers.get("content-length") ?? "0") > MAX_BODY_BYTES) return { ok: false, response: json({ error: "payload_too_large" }, 413) };
  const text = await request.text();
  if (Buffer.byteLength(text) > MAX_BODY_BYTES) return { ok: false, response: json({ error: "payload_too_large" }, 413) };
  try {
    return { ok: true, body: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, response: json({ error: "invalid_json" }, 400) };
  }
}

const invalid = (issues: Array<{ path: PropertyKey[]; message: string }>) =>
  json({ error: "validation", issues: issues.map((i) => ({ field: String(i.path[0] ?? ""), message: i.message })) }, 422);

/** Step 1: validate the content and hand back a short-lived token bound to it. */
export async function handlePrepare(request: Request, deps: ContactDeps = {}): Promise<Response> {
  const read = await readBody(request);
  if (!read.ok) return read.response;
  const limit = await checkIpRateLimit("contactPrepareIp", request.headers, deps.limiter);
  if (!limit.ok) return rateLimitResponse(limit);
  const parsed = contactRequestSchema.safeParse(read.body);
  if (!parsed.success) return invalid(parsed.error.issues);
  if (parsed.data.website) return json({ error: "validation", issues: [] }, 422); // honeypot
  try {
    const { SESSION_SECRET } = deps.secrets ?? parseEnvSubset(["SESSION_SECRET"], process.env);
    const content = { name: parsed.data.name, email: parsed.data.email, message: parsed.data.message };
    const { token } = await signConfirmToken(content, SESSION_SECRET, deps.now);
    return json({ token, expiresInSec: CONFIRM_TTL_SEC });
  } catch (error) {
    captureException(error, { area: "contact-prepare" });
    return json({ error: "temporarily_unavailable" }, 503);
  }
}

/** Step 2: the visitor pressed Send on the review screen. Stores the message once. */
export async function handleSend(request: Request, deps: ContactDeps = {}): Promise<Response> {
  const read = await readBody(request);
  if (!read.ok) return read.response;
  const limit = await checkIpRateLimit("contactIp", request.headers, deps.limiter);
  if (!limit.ok) return rateLimitResponse(limit);
  const parsed = sendRequestSchema.safeParse(read.body);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { token, website, ...content } = parsed.data;
  // A bot that filled the hidden field gets a normal-looking success and nothing is stored.
  if (website) return json({ ok: true });
  try {
    const secrets = deps.secrets ?? parseEnvSubset(["SESSION_SECRET", "IP_HASH_SECRET"], process.env);
    const jti = await verifyConfirmToken(token, content, secrets.SESSION_SECRET, deps.now);
    if (!jti) return json({ error: "confirmation_required", message: "Please review your message again and confirm." }, 400);
    const ip = getClientIp(request.headers);
    const saved = await saveContactMessage({
      ...content,
      email: content.email.toLowerCase(),
      status: "new",
      confirmJti: jti,
      ...(ip ? { ipHash: hashIdentifier(secrets.IP_HASH_SECRET, "contact", ip) } : {}),
      createdAt: deps.now ?? new Date(),
    });
    if (saved === "duplicate") return json({ error: "already_sent", message: "This message was already sent." }, 409);
    return json({ ok: true }, 201);
  } catch (error) {
    captureException(error, { area: "contact-send" });
    return json({ error: "temporarily_unavailable", message: "Could not send right now. Please try again shortly." }, 503);
  }
}
