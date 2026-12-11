import { requireAdminApi } from "@/lib/auth/require-admin";
import type { AdminSession } from "@/lib/auth/session";
import { isEntityKey, type EntityKey } from "@/lib/cms/entities";
import type { Failure } from "@/lib/data/admin";

/** Shared plumbing for the content API. Every handler runs requireAdminApi itself (session, Origin, CSRF). */

export const MAX_BODY_BYTES = 100_000;
const HEADERS = { "Cache-Control": "no-store" } as const;

export const json = (body: unknown, status = 200) => Response.json(body, { status, headers: HEADERS });

const STATUS_FOR: Record<Failure["code"], number> = {
  validation: 422, not_found: 404, conflict: 409, invalid_id: 400, must_unpublish: 409, not_seeded: 409,
};

export const failure = (f: Failure) =>
  json({ error: f.code, message: f.message, ...(f.issues ? { issues: f.issues } : {}) }, STATUS_FOR[f.code]);

export type Guarded = { ok: true; session: AdminSession; body: unknown } | { ok: false; response: Response };

/** Auth + CSRF + size-capped JSON body. `withBody: false` for DELETE. */
export async function guard(request: Request, withBody = true): Promise<Guarded> {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth;
  if (!withBody) return { ok: true, session: auth.session, body: undefined };
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > MAX_BODY_BYTES) return { ok: false, response: json({ error: "payload_too_large" }, 413) };
  const text = await request.text();
  if (Buffer.byteLength(text) > MAX_BODY_BYTES) return { ok: false, response: json({ error: "payload_too_large" }, 413) };
  try {
    return { ok: true, session: auth.session, body: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, response: json({ error: "invalid_json" }, 400) };
  }
}

export function entityOr404(raw: string): EntityKey | Response {
  return isEntityKey(raw) ? raw : json({ error: "unknown_entity" }, 404);
}
