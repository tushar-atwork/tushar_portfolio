import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { collectionsFor } from "../../db/collections";
import { ensureIndexes } from "../../db/indexes";
import { createSession, revokeAllSessions, revokeSession, verifySession } from "../session";
import { signSessionToken } from "../tokens";
import { openTestDb, type TestDb } from "../../../test/mongo";

const SECRET = "k".repeat(48);
let t: TestDb;
const deps = (now = new Date()) => ({ sessions: collectionsFor(t.db).adminSessions, secret: SECRET, now });

beforeAll(async () => {
  t = await openTestDb("session");
  await ensureIndexes(t.db);
});
afterAll(async () => {
  await t.cleanup();
});

describe("database-backed sessions", () => {
  it("creates a session that verifies, with a derived CSRF token", async () => {
    const s = await createSession({ userAgent: "UA" }, deps());
    const v = await verifySession(s.token, deps());
    expect(v?.csrfToken).toBe(s.csrfToken);
    expect(v?.expiresAt.getTime()).toBe(s.expiresAt.getTime());
  });

  it("stores only a hashed user agent and never the token", async () => {
    const s = await createSession({ userAgent: "Mozilla/5.0 secret-ish" }, deps());
    const docs = await collectionsFor(t.db).adminSessions.find({}).toArray();
    const json = JSON.stringify(docs);
    expect(json).not.toContain(s.token);
    expect(json).not.toContain("Mozilla");
  });

  it("issues a fresh session id on every login (no fixation)", async () => {
    const a = await createSession({}, deps());
    const b = await createSession({}, deps());
    expect(a.csrfToken).not.toBe(b.csrfToken);
    expect(a.token).not.toBe(b.token);
  });

  it("logout (revoke) invalidates the token immediately even though the JWT is still unexpired", async () => {
    const s = await createSession({}, deps());
    const v = await verifySession(s.token, deps());
    await revokeSession(v!.jti, deps());
    expect(await verifySession(s.token, deps())).toBeNull();
  });

  it("revoke-all invalidates every session", async () => {
    const a = await createSession({}, deps());
    const b = await createSession({}, deps());
    expect(await revokeAllSessions(deps())).toBeGreaterThanOrEqual(2);
    expect(await verifySession(a.token, deps())).toBeNull();
    expect(await verifySession(b.token, deps())).toBeNull();
  });

  it("rejects a validly signed token whose session record does not exist", async () => {
    const token = await signSessionToken({ jti: "x".repeat(43), expiresAt: new Date(Date.now() + 60_000) }, SECRET);
    expect(await verifySession(token, deps())).toBeNull();
  });

  it("enforces expiry itself instead of relying on the TTL sweep", async () => {
    const s = await createSession({}, deps());
    const later = new Date(Date.now() + 8 * 3600 * 1000 + 5_000);
    expect(await verifySession(s.token, deps(later))).toBeNull(); // JWT exp and DB expiresAt both passed
    // Even with a long-lived JWT, an expired DB record is rejected:
    const jti = (await collectionsFor(t.db).adminSessions.findOne({}, { sort: { createdAt: -1 } }))!.jti;
    await collectionsFor(t.db).adminSessions.updateOne({ jti }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    const longJwt = await signSessionToken({ jti, expiresAt: new Date(Date.now() + 3_600_000) }, SECRET);
    expect(await verifySession(longJwt, deps())).toBeNull();
  });

  it("rejects missing, empty, garbage and wrong-secret tokens", async () => {
    const s = await createSession({}, deps());
    expect(await verifySession(undefined, deps())).toBeNull();
    expect(await verifySession("", deps())).toBeNull();
    expect(await verifySession("garbage", deps())).toBeNull();
    expect(await verifySession(s.token, { ...deps(), secret: "z".repeat(48) })).toBeNull();
  });

  it("throws (so callers fail closed) when the store is unavailable", async () => {
    const broken = { findOne: () => Promise.reject(new Error("db down")) } as never;
    const s = await createSession({}, deps());
    await expect(verifySession(s.token, { sessions: broken, secret: SECRET })).rejects.toThrow("db down");
  });
});