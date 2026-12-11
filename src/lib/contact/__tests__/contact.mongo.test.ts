import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { closeMongoClient } from "../../db/client";
import { collectionsFor } from "../../db/collections";
import { ensureIndexes } from "../../db/indexes";
import { MongoCounterStore, type CounterStore } from "../../rate-limit/store";
import { openTestDb, testMongoUri, type TestDb } from "../../../test/mongo";
import { handlePrepare, handleSend, type ContactDeps } from "../handlers";
import { signConfirmToken } from "../token";

const SECRET = "test-secret-0123456789-0123456789-abcdef";
const OTHER = "other-secret-0123456789-0123456789-abcd";
let t: TestDb;
let store: CounterStore;
let ipCounter = 0;

beforeAll(async () => {
  t = await openTestDb("contact");
  await ensureIndexes(t.db);
  store = new MongoCounterStore(collectionsFor(t.db).usageCounters);
});
afterAll(async () => {
  await closeMongoClient();
  await t.cleanup();
});
beforeEach(async () => {
  vi.stubEnv("MONGODB_URI", testMongoUri());
  vi.stubEnv("MONGODB_DB", t.db.databaseName);
  vi.stubEnv("VERCEL", "1");
  ipCounter += 1; // a fresh client IP per test keeps limiter state independent
  await collectionsFor(t.db).contactMessages.deleteMany({});
});
afterEach(() => vi.unstubAllEnvs());

const ip = () => `203.0.113.${ipCounter}`;
const deps = (over: Partial<ContactDeps> = {}): ContactDeps => ({
  limiter: { store, secret: SECRET },
  secrets: { SESSION_SECRET: SECRET, IP_HASH_SECRET: SECRET },
  ...over,
});
const GOOD = { name: "Ada", email: "Ada@Example.com", message: "Hello Tushar, I would love to chat." };
const req = (url: string, body: unknown, headers: Record<string, string> = {}, raw?: string) =>
  new Request(`http://localhost:3000${url}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: "http://localhost:3000", host: "localhost:3000", "x-vercel-forwarded-for": ip(), ...headers },
    body: raw ?? JSON.stringify(body),
  });
const stored = () => collectionsFor(t.db).contactMessages.find({}).toArray();

async function prepare(body: unknown = GOOD) {
  const res = await handlePrepare(req("/api/contact/prepare", body), deps());
  return { res, data: (await res.json()) as { token?: string } };
}

describe("contact: two-step confirmation", () => {
  it("prepare returns a token; send with it stores exactly one message (email normalised)", async () => {
    const { data } = await prepare();
    expect(data.token).toBeTruthy();
    expect(await stored()).toHaveLength(0); // nothing stored by prepare
    const res = await handleSend(req("/api/contact", { ...GOOD, token: data.token }), deps());
    expect(res.status).toBe(201);
    const docs = await stored();
    expect(docs).toHaveLength(1);
    expect(docs[0]).toMatchObject({ name: "Ada", email: "ada@example.com", status: "new" });
    expect(docs[0]!.ipHash).toHaveLength(32);
    expect(JSON.stringify(docs[0])).not.toContain("203.0.113");
  });

  it("send without a token, or with a token for different text, is refused and stores nothing", async () => {
    expect((await handleSend(req("/api/contact", GOOD), deps())).status).toBe(422);
    const { data } = await prepare();
    const edited = await handleSend(req("/api/contact", { ...GOOD, message: "A totally different message!", token: data.token }), deps());
    expect(edited.status).toBe(400);
    expect(await stored()).toHaveLength(0);
  });

  it("a token cannot be replayed (single use)", async () => {
    const { data } = await prepare();
    expect((await handleSend(req("/api/contact", { ...GOOD, token: data.token }), deps())).status).toBe(201);
    expect((await handleSend(req("/api/contact", { ...GOOD, token: data.token }), deps())).status).toBe(409);
    expect(await stored()).toHaveLength(1);
  });

  it("rejects expired tokens and tokens signed with another secret", async () => {
    const past = new Date(Date.now() - 3600_000);
    const expired = (await signConfirmToken({ ...GOOD }, SECRET, past)).token;
    expect((await handleSend(req("/api/contact", { ...GOOD, token: expired }), deps())).status).toBe(400);
    const forged = (await signConfirmToken({ ...GOOD }, OTHER)).token;
    expect((await handleSend(req("/api/contact", { ...GOOD, token: forged }), deps())).status).toBe(400);
    expect(await stored()).toHaveLength(0);
  });
});

describe("contact: abuse controls", () => {
  it("validates input and never reflects stored data", async () => {
    const bad = await handlePrepare(req("/api/contact/prepare", { name: "", email: "nope", message: "short" }), deps());
    expect(bad.status).toBe(422);
    const body = (await bad.json()) as { issues: Array<{ field: string }> };
    expect(body.issues.map((i) => i.field).sort()).toEqual(["email", "message", "name"]);
    expect((await handlePrepare(req("/api/contact/prepare", { ...GOOD, extra: 1 }), deps())).status).toBe(422); // strict
  });

  it("honeypot: pretends to succeed but stores nothing and issues no token", async () => {
    expect((await handlePrepare(req("/api/contact/prepare", { ...GOOD, website: "http://spam" }), deps())).status).toBe(422);
    const { data } = await prepare();
    const res = await handleSend(req("/api/contact", { ...GOOD, website: "x", token: data.token }), deps());
    expect(res.status).toBe(200);
    expect(await stored()).toHaveLength(0);
  });

  it("rejects cross-origin, non-JSON and oversized requests", async () => {
    expect((await handlePrepare(req("/api/contact/prepare", GOOD, { origin: "https://evil.example" }), deps())).status).toBe(403);
    expect((await handlePrepare(req("/api/contact/prepare", GOOD, { "content-type": "text/plain" }), deps())).status).toBe(415);
    const big = JSON.stringify({ ...GOOD, message: "x".repeat(20_000) });
    expect((await handlePrepare(req("/api/contact/prepare", null, {}, big), deps())).status).toBe(413);
    expect((await handlePrepare(req("/api/contact/prepare", null, {}, "{not json"), deps())).status).toBe(400);
  });

  it("rate limits sending per IP (429 with Retry-After)", async () => {
    const same = { "x-vercel-forwarded-for": "198.51.100.200" };
    let last: Response | undefined;
    for (let i = 0; i < 6; i += 1) {
      const { data } = await (async () => {
        const r = await handlePrepare(req("/api/contact/prepare", GOOD, same), deps());
        return { data: (await r.json()) as { token: string } };
      })();
      last = await handleSend(req("/api/contact", { ...GOOD, message: `Message number ${i} for the limiter`, token: data.token }, same), deps());
    }
    // prepare and send have separate budgets; the 6th send is over the 5/hour limit
    expect(last!.status).toBe(429);
    expect(last!.headers.get("retry-after")).toBeTruthy();
  });

  it("fails closed when the client IP cannot be determined", async () => {
    vi.stubEnv("VERCEL", "");
    const res = await handlePrepare(req("/api/contact/prepare", GOOD), deps());
    expect(res.status).toBe(503);
    expect(await stored()).toHaveLength(0);
  });

  it("fails closed when the counter store is down", async () => {
    const broken: CounterStore = { incrementIfWithinLimit: async () => { throw new Error("db down"); } } as unknown as CounterStore;
    const res = await handleSend(req("/api/contact", { ...GOOD, token: "x".repeat(30) }), deps({ limiter: { store: broken, secret: SECRET } }));
    expect(res.status).toBe(503);
  });
});
