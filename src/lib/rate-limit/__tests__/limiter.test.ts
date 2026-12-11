import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { MongoClient } from "mongodb";
import { collectionsFor } from "../../db/collections";
import { ensureIndexes } from "../../db/indexes";
import {
  RATE_POLICIES, checkIpRateLimit, checkRateLimit, consumeDailyBudget, hashIdentifier,
  rateLimitResponse, windowBounds, type RateLimitResult,
} from "../limiter";
import { CounterStoreError, MongoCounterStore, type CounterStore } from "../store";
import { openTestDb, type TestDb } from "../../../test/mongo";

const SECRET = "test-secret-0123456789-0123456789-abcdef";
let t: TestDb;
let store: CounterStore;

beforeAll(async () => {
  t = await openTestDb("limiter");
  await ensureIndexes(t.db);
  store = new MongoCounterStore(collectionsFor(t.db).usageCounters);
});
afterAll(async () => {
  await t.cleanup();
});
afterEach(() => {
  vi.unstubAllEnvs();
});

const T0 = Date.UTC(2026, 0, 1, 12, 0, 0); // fixed clock
const deps = (now = T0) => ({ store, secret: SECRET, now });

describe("checkRateLimit", () => {
  it("allows up to the limit then returns 'limited' with Retry-After", async () => {
    const { limit } = RATE_POLICIES.contactIp;
    for (let i = 0; i < limit; i += 1) {
      expect((await checkRateLimit("contactIp", "203.0.113.1", deps())).ok).toBe(true);
    }
    const denied = await checkRateLimit("contactIp", "203.0.113.1", deps());
    expect(denied).toMatchObject({ ok: false, reason: "limited" });
    if (!denied.ok && denied.reason === "limited") {
      const { endMs } = windowBounds(T0, RATE_POLICIES.contactIp.windowSec);
      expect(denied.retryAfterSec).toBe(Math.ceil((endMs - T0) / 1000));
    }
  });

  it("is per identifier and per limiter", async () => {
    for (let i = 0; i < RATE_POLICIES.contactIp.limit; i += 1) await checkRateLimit("contactIp", "198.51.100.7", deps());
    expect((await checkRateLimit("contactIp", "198.51.100.7", deps())).ok).toBe(false);
    expect((await checkRateLimit("contactIp", "198.51.100.8", deps())).ok).toBe(true); // other IP
    expect((await checkRateLimit("aiChatIp", "198.51.100.7", deps())).ok).toBe(true); // other limiter
  });

  it("window expiry: a new window allows again; the old window stays denied", async () => {
    const { limit, windowSec } = RATE_POLICIES.adminLoginIpShort;
    const start = Date.UTC(2026, 0, 1, 13, 0, 5);
    for (let i = 0; i < limit; i += 1) expect((await checkRateLimit("adminLoginIpShort", "192.0.2.1", deps(start))).ok).toBe(true);
    expect((await checkRateLimit("adminLoginIpShort", "192.0.2.1", deps(start + 1000))).ok).toBe(false);
    const nextWindow = windowBounds(start, windowSec).endMs + 1;
    expect((await checkRateLimit("adminLoginIpShort", "192.0.2.1", deps(nextWindow))).ok).toBe(true);
    expect((await checkRateLimit("adminLoginIpShort", "192.0.2.1", deps(start + 2000))).ok).toBe(false);
  });

  it("stores expireAt after the window end (TTL sweep lag cannot extend a block)", async () => {
    await checkRateLimit("uploadSession", "sess-1", deps());
    const docs = await collectionsFor(t.db).usageCounters.find({ _id: /^rl:uploadSession:/ }).toArray();
    const { endMs } = windowBounds(T0, RATE_POLICIES.uploadSession.windowSec);
    expect(docs[0]!.expireAt.getTime()).toBeGreaterThanOrEqual(endMs);
  });

  it("never stores raw identifiers", async () => {
    await checkRateLimit("aiChatIp", "203.0.113.250", deps());
    const all = await collectionsFor(t.db).usageCounters.find({}).toArray();
    expect(JSON.stringify(all)).not.toContain("203.0.113.250");
    expect(hashIdentifier(SECRET, "aiChatIp", "203.0.113.250")).toHaveLength(32);
  });

  it("enforces the exact limit under 200 parallel requests", async () => {
    const results = await Promise.all(
      Array.from({ length: 200 }, () => checkRateLimit("aiChatIp", "203.0.113.99", deps())),
    );
    expect(results.filter((r) => r.ok)).toHaveLength(RATE_POLICIES.aiChatIp.limit);
  });
});

describe("failure behaviour: never allow when the limiter cannot decide", () => {
  const failing: CounterStore = {
    incrementIfWithinLimit: () => Promise.reject(new CounterStoreError("down")),
  };

  it.each(Object.keys(RATE_POLICIES) as (keyof typeof RATE_POLICIES)[])("%s denies when the store fails", async (name) => {
    const result = await checkRateLimit(name, "x", { store: failing, secret: SECRET, now: T0 });
    expect(result).toMatchObject({ ok: false, reason: "unavailable", detail: "store_error" });
  });

  it("denies when MongoDB is genuinely unreachable (real client, bounded time)", async () => {
    const dead = new MongoClient("mongodb://127.0.0.1:1", { serverSelectionTimeoutMS: 300, connectTimeoutMS: 300 });
    try {
      const deadStore = new MongoCounterStore(collectionsFor(dead.db("x")).usageCounters, 1500);
      const started = Date.now();
      const result = await checkRateLimit("adminLoginIpShort", "192.0.2.50", { store: deadStore, secret: SECRET, now: T0 });
      expect(result).toMatchObject({ ok: false, reason: "unavailable" });
      expect(Date.now() - started).toBeLessThan(5000);
    } finally {
      await dead.close();
    }
  });

  it("denies when configuration is missing (no secret, no fallback)", async () => {
    vi.stubEnv("IP_HASH_SECRET", "");
    const result = await checkRateLimit("contactIp", "x", { store, now: T0 });
    expect(result).toMatchObject({ ok: false, reason: "unavailable", detail: "config_error" });
  });

  it("denies when MongoDB is not configured at all (production-like: no URI)", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("MONGODB_URI", "");
    const result = await checkRateLimit("contactIp", "x", { secret: SECRET, now: T0 });
    expect(result).toMatchObject({ ok: false, reason: "unavailable" });
  });

  it("denies when the client IP cannot be determined", async () => {
    // Test env is neither Vercel nor development, so no IP can be trusted.
    const result = await checkIpRateLimit("aiChatIp", { get: () => "6.6.6.6" }, deps());
    expect(result).toMatchObject({ ok: false, reason: "unavailable", detail: "no_client_ip" });
  });

  it("uses the Vercel-provided IP, ignoring spoofed x-forwarded-for", async () => {
    vi.stubEnv("VERCEL", "1");
    const headers = new Headers({ "x-vercel-forwarded-for": "203.0.113.77", "x-forwarded-for": "6.6.6.6" });
    for (let i = 0; i < RATE_POLICIES.contactIp.limit; i += 1) await checkIpRateLimit("contactIp", headers, deps());
    expect((await checkIpRateLimit("contactIp", headers, deps())).ok).toBe(false);
    // Changing only the spoofable header must not escape the limit.
    const spoofed = new Headers({ "x-vercel-forwarded-for": "203.0.113.77", "x-forwarded-for": "7.7.7.7" });
    expect((await checkIpRateLimit("contactIp", spoofed, deps())).ok).toBe(false);
  });
});

describe("consumeDailyBudget", () => {
  it("enforces the daily budget and rolls over at UTC midnight", async () => {
    const day1 = Date.UTC(2026, 5, 10, 23, 0, 0);
    expect((await consumeDailyBudget("ai-tokens", 600, 1000, deps(day1))).ok).toBe(true);
    expect((await consumeDailyBudget("ai-tokens", 600, 1000, deps(day1 + 1000))).ok).toBe(false);
    expect((await consumeDailyBudget("ai-tokens", 400, 1000, deps(day1 + 2000))).ok).toBe(true);
    const day2 = Date.UTC(2026, 5, 11, 0, 0, 1);
    expect((await consumeDailyBudget("ai-tokens", 600, 1000, deps(day2))).ok).toBe(true);
  });

  it("denies when the store fails", async () => {
    const failing: CounterStore = { incrementIfWithinLimit: () => Promise.reject(new CounterStoreError("down")) };
    expect(await consumeDailyBudget("b", 1, 10, { store: failing, now: T0 })).toMatchObject({ ok: false, reason: "unavailable" });
  });
});

describe("rateLimitResponse", () => {
  const map = (r: RateLimitResult) => rateLimitResponse(r as Exclude<RateLimitResult, { ok: true }>);
  it("429 for limited, 503 for unavailable, both with Retry-After and no-store", async () => {
    const limited = map({ ok: false, reason: "limited", retryAfterSec: 42 });
    expect(limited.status).toBe(429);
    expect(limited.headers.get("Retry-After")).toBe("42");
    expect(limited.headers.get("Cache-Control")).toBe("no-store");
    const down = map({ ok: false, reason: "unavailable", retryAfterSec: 30, detail: "store_error" });
    expect(down.status).toBe(503);
    expect(down.headers.get("Retry-After")).toBe("30");
    const body = await down.json();
    expect(JSON.stringify(body)).not.toMatch(/mongo|store_error|stack/i);
  });
});
