import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { Collection } from "mongodb";
import { getCollections } from "../db/collections.ts";
import type { AdminSessionDoc } from "../db/schemas.ts";
import { parseEnvSubset } from "../env.ts";
import { SESSION_TTL_SEC } from "./config.ts";
import { csrfTokenFor, signSessionToken, verifySessionToken } from "./tokens.ts";

/**
 * Database-backed admin sessions. A signed token alone is never enough: the
 * session id (jti) must also exist in `adminSessions` and be unexpired, which
 * is what makes logout and "revoke all" take effect immediately. The TTL index
 * only cleans up; expiry is enforced here explicitly (TTL sweeps lag ~60s).
 */

export type SessionDeps = {
  sessions?: Collection<AdminSessionDoc>;
  secret?: string;
  now?: Date;
};

export type AdminSession = { jti: string; csrfToken: string; expiresAt: Date };

const LAST_SEEN_THROTTLE_MS = 5 * 60 * 1000;

async function resolve(deps: SessionDeps) {
  return {
    sessions: deps.sessions ?? (await getCollections()).adminSessions,
    secret: deps.secret ?? parseEnvSubset(["SESSION_SECRET"], process.env).SESSION_SECRET,
    now: deps.now ?? new Date(),
  };
}

export async function createSession(
  input: { userAgent?: string | null } = {},
  deps: SessionDeps = {},
): Promise<{ token: string; csrfToken: string; expiresAt: Date; maxAgeSec: number }> {
  const { sessions, secret, now } = await resolve(deps);
  const jti = randomBytes(32).toString("base64url"); // fresh on every login: no session fixation
  const expiresAt = new Date(now.getTime() + SESSION_TTL_SEC * 1000);
  await sessions.insertOne({
    jti,
    userAgentHash: input.userAgent ? createHash("sha256").update(input.userAgent).digest("hex") : undefined,
    createdAt: now,
    lastSeenAt: now,
    expiresAt,
  });
  const token = await signSessionToken({ jti, expiresAt, now }, secret);
  return { token, csrfToken: csrfTokenFor(jti, secret), expiresAt, maxAgeSec: SESSION_TTL_SEC };
}

/** Returns the session for a valid, unrevoked, unexpired token; otherwise null. Throws only on store errors. */
export async function verifySession(token: string | undefined | null, deps: SessionDeps = {}): Promise<AdminSession | null> {
  if (!token) return null;
  const { sessions, secret, now } = await resolve(deps);
  const claims = await verifySessionToken(token, secret, now);
  if (!claims) return null;
  const doc = await sessions.findOne({ jti: claims.jti });
  if (!doc || doc.expiresAt.getTime() <= now.getTime()) return null;
  if (now.getTime() - doc.lastSeenAt.getTime() > LAST_SEEN_THROTTLE_MS) {
    await sessions.updateOne({ jti: claims.jti }, { $set: { lastSeenAt: now } }).catch(() => undefined);
  }
  return { jti: claims.jti, csrfToken: csrfTokenFor(claims.jti, secret), expiresAt: doc.expiresAt };
}

export async function revokeSession(jti: string, deps: SessionDeps = {}): Promise<void> {
  const { sessions } = await resolve(deps);
  await sessions.deleteOne({ jti });
}

export async function revokeAllSessions(deps: SessionDeps = {}): Promise<number> {
  const { sessions } = await resolve(deps);
  return (await sessions.deleteMany({})).deletedCount;
}