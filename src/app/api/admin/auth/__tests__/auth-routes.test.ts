import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { closeMongoClient } from "@/lib/db/client";
import { collectionsFor } from "@/lib/db/collections";
import { ensureIndexes } from "@/lib/db/indexes";
import { hashPassword } from "@/lib/auth/password";
import { RATE_POLICIES } from "@/lib/rate-limit/limiter";
import { openTestDb, testMongoUri, type TestDb } from "@/test/mongo";
import { POST as login } from "../login/route";
import { POST as logout } from "../logout/route";
import { POST as revokeAll } from "../revoke-all/route";
import { GET as sessionInfo } from "../session/route";

const PASSWORD = "a long test password 123!";
const USERNAME = "site-owner";
const HOST = "site.test";
let t: TestDb;
let HASH: string;

beforeAll(async () => {
  HASH = await hashPassword(PASSWORD, { memoryCost: 8, timeCost: 1 });
  t = await openTestDb("authroutes");
  await ensureIndexes(t.db);
});
afterAll(async () => {
  await closeMongoClient();
  await t.cleanup();
});

function useEnv(extra: Record<string, string> = {}) {
  vi.stubEnv("NODE_ENV", "development"); // trusted loopback IP, no Secure flag
  vi.stubEnv("MONGODB_URI", testMongoUri());
  vi.stubEnv("MONGODB_DB", t.db.databaseName);
  vi.stubEnv("SESSION_SECRET", "s".repeat(48));
  vi.stubEnv("IP_HASH_SECRET", "i".repeat(48));
  vi.stubEnv("ADMIN_USERNAME", USERNAME);
  vi.stubEnv("ADMIN_PASSWORD_HASH", HASH);
  vi.stubEnv("ADMIN_PATH", "studio-7f3k2x9q");
  for (const [k, v] of Object.entries(extra)) vi.stubEnv(k, v);
}

beforeEach(async () => {
  useEnv();
  const c = collectionsFor(t.db);
  await Promise.all([c.usageCounters.deleteMany({}), c.adminSessions.deleteMany({}), c.auditLogs.deleteMany({})]);
});
afterEach(() => vi.unstubAllEnvs());

const url = (path: string) => `https://${HOST}${path}`;
const post = (path: string, init: { body?: unknown; headers?: Record<string, string> } = {}) =>
  new Request(url(path), {
    method: "POST",
    headers: { origin: `https://${HOST}`, host: HOST, "content-type": "application/json", ...init.headers },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
const doLogin = (password = PASSWORD, headers: Record<string, string> = {}, username = USERNAME) =>
  login(post("/api/admin/auth/login", { body: { username, password }, headers }));

async function signIn() {
  const res = await doLogin();
  expect(res.status).toBe(200);
  const cookie = res.headers.get("set-cookie")!;
  const pair = cookie.split(";")[0]!;
  const info = await sessionInfo(new Request(url("/api/admin/auth/session"), { headers: { cookie: pair, host: HOST } }));
  const { csrfToken } = (await info.json()) as { csrfToken: string };
  return { cookie: pair, csrfToken, setCookie: cookie };
}

describe("POST /api/admin/auth/login", () => {
  it("signs in with the right password: HttpOnly Lax cookie, Path=/, redirect to the private URL", async () => {
    const res = await doLogin();
    expect(res.status).toBe(200);
    const cookie = res.headers.get("set-cookie")!;
    expect(cookie).toMatch(/^admin_session=ey/);
    for (const p of ["HttpOnly", "SameSite=Lax", "Path=/", "Max-Age=28800"]) expect(cookie).toContain(p);
    expect(await res.json()).toEqual({ ok: true, redirectTo: "/studio-7f3k2x9q" });
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("production cookie is Secure and __Host- prefixed", async () => {
    useEnv({ NODE_ENV: "production", VERCEL: "1" });
    const res = await login(post("/api/admin/auth/login", { body: { username: USERNAME, password: PASSWORD }, headers: { "x-vercel-forwarded-for": "203.0.113.4" } }));
    expect(res.status).toBe(200);
    const cookie = res.headers.get("set-cookie")!;
    expect(cookie).toMatch(/^__Host-admin_session=/);
    expect(cookie).toContain("Secure");
  });

  it("rejects a wrong password with a generic 401 and records a failed-login audit entry", async () => {
    const res = await doLogin("wrong password");
    expect(res.status).toBe(401);
    expect(res.headers.get("set-cookie")).toBeNull();
    const body = await res.text();
    expect(body).toBe(JSON.stringify({ error: "invalid_credentials" }));
    expect(body).not.toContain("wrong password");
    const audit = await collectionsFor(t.db).auditLogs.find({}).toArray();
    expect(audit.map((a) => a.action)).toEqual(["login_failed"]);
    expect(JSON.stringify(audit)).not.toContain("wrong password");
  });

  it("a wrong username with the RIGHT password gets the identical generic 401 (no username oracle)", async () => {
    const wrongUser = await doLogin(PASSWORD, {}, "someone-else");
    const wrongPass = await doLogin("wrong password");
    expect(wrongUser.status).toBe(401);
    expect(wrongUser.headers.get("set-cookie")).toBeNull();
    expect(await wrongUser.text()).toBe(await wrongPass.text());
  });

  it("the username is case-sensitive and the account limiter key does not depend on it", async () => {
    expect((await doLogin(PASSWORD, {}, "SITE-OWNER")).status).toBe(401);
    const counters = await collectionsFor(t.db).usageCounters.find({}).toArray();
    expect(JSON.stringify(counters)).not.toMatch(/site-owner|SITE-OWNER/i);
  });

  it("refuses to sign in with the development placeholder username on the production deployment", async () => {
    useEnv({ ADMIN_USERNAME: "admin", VERCEL_ENV: "production" });
    const res = await doLogin(PASSWORD, {}, "admin");
    expect(res.status).toBe(503);
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  it("allows the placeholder username on preview and local environments", async () => {
    useEnv({ ADMIN_USERNAME: "admin", VERCEL_ENV: "preview" });
    expect((await doLogin(PASSWORD, {}, "admin")).status).toBe(200);
  });

  it("returns 503 when ADMIN_USERNAME is missing", async () => {
    useEnv({ ADMIN_USERNAME: "" });
    expect((await doLogin()).status).toBe(503);
  });

  it("never echoes the password, the hash or secrets in any response", async () => {
    for (const res of [await doLogin(), await doLogin("nope")]) {
      const text = await res.text();
      for (const secret of [PASSWORD, HASH, "s".repeat(48), "i".repeat(48)]) expect(text).not.toContain(secret);
    }
  });

  it("rejects malformed bodies", async () => {
    for (const body of [{}, { password: "x" }, { username: USERNAME }, { username: "", password: "x" }, { username: USERNAME, password: "" }, { username: 1, password: "x" }, { username: USERNAME, password: 123 }, { username: USERNAME, password: "x", extra: 1 }, "str"]) {
      await collectionsFor(t.db).usageCounters.deleteMany({}); // malformed attempts also count toward limits
      expect((await login(post("/api/admin/auth/login", { body }))).status).toBe(400);
    }
    await collectionsFor(t.db).usageCounters.deleteMany({});
    const huge = await login(post("/api/admin/auth/login", { body: { username: USERNAME, password: "x".repeat(5000) } }));
    expect(huge.status).toBe(400);
  });

  it("rejects cross-origin and Origin-less requests with 403", async () => {
    expect((await doLogin(PASSWORD, { origin: "https://evil.test" })).status).toBe(403);
    const noOrigin = new Request(url("/api/admin/auth/login"), { method: "POST", headers: { host: HOST, "content-type": "application/json" }, body: JSON.stringify({ username: USERNAME, password: PASSWORD }) });
    expect((await login(noOrigin)).status).toBe(403);
  });

  it("rate limits: blocks the attempt after the per-IP short-window limit, even with the right password", async () => {
    const { limit } = RATE_POLICIES.adminLoginIpShort;
    for (let i = 0; i < limit; i += 1) expect((await doLogin("wrong")).status).toBe(401);
    const blocked = await doLogin(PASSWORD);
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(blocked.headers.get("set-cookie")).toBeNull();
  });

  it("fails closed with 503 when the client IP cannot be determined", async () => {
    useEnv({ NODE_ENV: "test" }); // neither Vercel nor development
    const res = await doLogin();
    expect(res.status).toBe(503);
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  it("fails closed with 503 when MongoDB is unreachable", async () => {
    await closeMongoClient();
    vi.stubEnv("MONGODB_URI", "mongodb://127.0.0.1:1");
    const res = await doLogin();
    expect(res.status).toBe(503);
    expect(res.headers.get("set-cookie")).toBeNull();
    vi.stubEnv("MONGODB_URI", testMongoUri());
    await closeMongoClient();
  }, 30_000);

  it("returns 503 (not a login) when ADMIN_PASSWORD_HASH is missing or malformed", async () => {
    useEnv({ ADMIN_PASSWORD_HASH: "" });
    expect((await doLogin()).status).toBe(503);
    useEnv({ ADMIN_PASSWORD_HASH: "$2b$10$notargon" });
    expect((await doLogin()).status).toBe(503);
  });
});

describe("authenticated admin APIs", () => {
  it("session endpoint: 401 without a cookie, 401 with a garbage cookie, 200 with a real one", async () => {
    expect((await sessionInfo(new Request(url("/api/admin/auth/session")))).status).toBe(401);
    expect((await sessionInfo(new Request(url("/api/admin/auth/session"), { headers: { cookie: "admin_session=garbage" } }))).status).toBe(401);
    const { cookie } = await signIn();
    const ok = await sessionInfo(new Request(url("/api/admin/auth/session"), { headers: { cookie } }));
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ authenticated: true });
  });

  it("state-changing endpoints require the CSRF token", async () => {
    const { cookie } = await signIn();
    const noCsrf = await logout(post("/api/admin/auth/logout", { headers: { cookie } }));
    expect(noCsrf.status).toBe(403);
    expect(await noCsrf.json()).toEqual({ error: "invalid_csrf" });
    const wrong = await logout(post("/api/admin/auth/logout", { headers: { cookie, "x-csrf-token": "nope" } }));
    expect(wrong.status).toBe(403);
  });

  it("state-changing endpoints require a same-origin request even with a valid session and CSRF token", async () => {
    const { cookie, csrfToken } = await signIn();
    const res = await logout(post("/api/admin/auth/logout", { headers: { cookie, "x-csrf-token": csrfToken, origin: "https://evil.test" } }));
    expect(res.status).toBe(403);
  });

  it("a CSRF token from another session is rejected", async () => {
    const a = await signIn();
    const b = await signIn();
    const res = await logout(post("/api/admin/auth/logout", { headers: { cookie: a.cookie, "x-csrf-token": b.csrfToken } }));
    expect(res.status).toBe(403);
  });

  it("logout invalidates the session server-side, clears the cookie, and is audited", async () => {
    const { cookie, csrfToken } = await signIn();
    const res = await logout(post("/api/admin/auth/logout", { headers: { cookie, "x-csrf-token": csrfToken } }));
    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toContain("Max-Age=0");
    // The OLD cookie must no longer work, even though the client could keep sending it.
    expect((await sessionInfo(new Request(url("/api/admin/auth/session"), { headers: { cookie } }))).status).toBe(401);
    const actions = (await collectionsFor(t.db).auditLogs.find({}).toArray()).map((a) => a.action);
    expect(actions).toEqual(expect.arrayContaining(["login", "logout"]));
  });

  it("revoke-all signs out every session", async () => {
    const a = await signIn();
    const b = await signIn();
    const res = await revokeAll(post("/api/admin/auth/revoke-all", { headers: { cookie: a.cookie, "x-csrf-token": a.csrfToken } }));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, revoked: 2 });
    for (const s of [a, b]) {
      expect((await sessionInfo(new Request(url("/api/admin/auth/session"), { headers: { cookie: s.cookie } }))).status).toBe(401);
    }
  });

  it("fails closed (401) when the session store is down", async () => {
    const { cookie } = await signIn();
    await closeMongoClient();
    vi.stubEnv("MONGODB_URI", "mongodb://127.0.0.1:1");
    const res = await sessionInfo(new Request(url("/api/admin/auth/session"), { headers: { cookie } }));
    expect(res.status).toBe(401);
    vi.stubEnv("MONGODB_URI", testMongoUri());
    await closeMongoClient();
  }, 30_000);
});