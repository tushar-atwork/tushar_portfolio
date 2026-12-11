import { z } from "zod";
import { getClientIp } from "@/lib/client-ip";
import { captureException } from "@/lib/monitoring";
import { parseEnvSubset } from "@/lib/env";
import { isUnsafeProductionUsername, usernameMatches } from "@/lib/auth/credentials";
import { checkPassword } from "@/lib/auth/password";
import { adminHref } from "@/lib/auth/paths";
import { isSameOrigin, serializeSessionCookie } from "@/lib/auth/request-guards";
import { createSession } from "@/lib/auth/session";
import { writeAuditLog } from "@/lib/data/audit";
import { checkIpRateLimit, checkRateLimit, hashIdentifier, rateLimitResponse } from "@/lib/rate-limit/limiter";

export const dynamic = "force-dynamic";

const bodySchema = z
  .object({ username: z.string().min(1).max(64), password: z.string().min(1).max(256) })
  .strict();
const NO_STORE = { "Cache-Control": "no-store" };
const json = (body: unknown, status: number, headers: HeadersInit = {}) =>
  Response.json(body, { status, headers: { ...NO_STORE, ...headers } });
const unavailable = () => json({ error: "temporarily_unavailable" }, 503, { "Retry-After": "30" });

export async function POST(request: Request) {
  // 1. Origin validation (login CSRF).
  if (!isSameOrigin(request.headers, new URL(request.url).host)) {
    return json({ error: "forbidden_origin" }, 403);
  }

  // 2. Distributed rate limits BEFORE any expensive work. Fail closed on any
  //    limiter problem (store down, unknown IP, bad config): never allow.
  //    The account limiter uses a fixed key, not the supplied username, so
  //    attackers cannot create unbounded keys or probe which usernames exist.
  const limits = [
    await checkIpRateLimit("adminLoginIpShort", request.headers),
    await checkIpRateLimit("adminLoginIpLong", request.headers),
    await checkRateLimit("adminLoginAccount", "admin"),
  ];
  const blocked = limits.find((r) => !r.ok);
  if (blocked && !blocked.ok) return rateLimitResponse(blocked);

  // 3. Config and input.
  let env;
  try {
    env = parseEnvSubset(
      ["ADMIN_USERNAME", "ADMIN_PASSWORD_HASH", "IP_HASH_SECRET", "SESSION_SECRET", "ADMIN_PATH"],
      process.env,
    );
  } catch (error) {
    captureException(error, { area: "admin-login", reason: "config" });
    return unavailable();
  }
  if (isUnsafeProductionUsername(env.ADMIN_USERNAME, process.env.VERCEL_ENV)) {
    // Temporary development credentials must never be live on the production deployment.
    captureException(new Error("ADMIN_USERNAME is a development placeholder in production"), { area: "admin-login" });
    return unavailable();
  }
  let username: string;
  let password: string;
  try {
    const raw = await request.text();
    if (raw.length > 2048) return json({ error: "invalid_request" }, 400);
    ({ username, password } = bodySchema.parse(JSON.parse(raw)));
  } catch {
    return json({ error: "invalid_request" }, 400);
  }

  const ip = getClientIp(request.headers);
  const ipHash = ip ? hashIdentifier(env.IP_HASH_SECRET, "audit", ip) : undefined;

  // 4. Verify. Argon2id ALWAYS runs, even for a wrong username, so response
  //    time does not reveal whether the username was right. Both must match.
  const userOk = usernameMatches(username, env.ADMIN_USERNAME);
  const check = await checkPassword(env.ADMIN_PASSWORD_HASH, password);
  if (check === "invalid_hash") {
    captureException(new Error("ADMIN_PASSWORD_HASH is not a valid Argon2id hash"), { area: "admin-login" });
    return unavailable();
  }
  if (!userOk || check !== "ok") {
    await writeAuditLog({ action: "login_failed", entityType: "session", summary: "Failed admin login", ipHash });
    return json({ error: "invalid_credentials" }, 401); // generic: no hint which field was wrong
  }

  // 5. Success: new session (fresh id), cookie, audit.
  let session;
  try {
    session = await createSession({ userAgent: request.headers.get("user-agent") });
  } catch (error) {
    captureException(error, { area: "admin-login", reason: "session-store" });
    return unavailable();
  }
  await writeAuditLog({ action: "login", entityType: "session", summary: "Admin signed in", ipHash });
  return json({ ok: true, redirectTo: adminHref() }, 200, {
    "Set-Cookie": serializeSessionCookie(session.token, session.maxAgeSec),
  });
}