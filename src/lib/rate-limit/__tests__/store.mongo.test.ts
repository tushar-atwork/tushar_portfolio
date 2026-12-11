import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MongoClient, type Collection } from "mongodb";
import type { UsageCounterDoc } from "../../db/schemas";
import { collectionsFor } from "../../db/collections";
import { ensureIndexes } from "../../db/indexes";
import { CounterStoreError, MongoCounterStore } from "../store";
import { openTestDb, testMongoUri, type TestDb } from "../../../test/mongo";

let t: TestDb;
const expireAt = () => new Date(Date.now() + 3_600_000);

beforeAll(async () => {
  t = await openTestDb("store");
  await ensureIndexes(t.db);
});
afterAll(async () => {
  await t.cleanup();
});

const countOf = async (key: string) => (await collectionsFor(t.db).usageCounters.findOne({ _id: key }))?.count;

describe("MongoCounterStore under concurrency (real MongoDB)", () => {
  it("allows exactly `limit` of 300 parallel requests on one key", async () => {
    const store = new MongoCounterStore(collectionsFor(t.db).usageCounters);
    const results = await Promise.all(
      Array.from({ length: 300 }, () => store.incrementIfWithinLimit({ key: "c1", amount: 1, limit: 25, expireAt: expireAt() })),
    );
    expect(results.filter((r) => r.allowed)).toHaveLength(25);
    expect(await countOf("c1")).toBe(25); // never exceeds the limit
  });

  it("holds across independent clients (simulating separate Vercel instances)", async () => {
    const clients = await Promise.all(
      Array.from({ length: 4 }, async () => {
        const c = new MongoClient(testMongoUri());
        await c.connect();
        return c;
      }),
    );
    try {
      const stores = clients.map((c) => new MongoCounterStore(collectionsFor(c.db(t.db.databaseName)).usageCounters));
      const results = await Promise.all(
        Array.from({ length: 400 }, (_, i) =>
          stores[i % stores.length]!.incrementIfWithinLimit({ key: "multi", amount: 1, limit: 40, expireAt: expireAt() }),
        ),
      );
      expect(results.filter((r) => r.allowed)).toHaveLength(40);
      expect(await countOf("multi")).toBe(40);
    } finally {
      await Promise.all(clients.map((c) => c.close()));
    }
  });

  it("handles the first-insert race: every request under the limit is allowed", async () => {
    // All 50 hit a brand-new key at once; losers of the insert race get E11000 and must retry.
    const store = new MongoCounterStore(collectionsFor(t.db).usageCounters);
    for (let round = 0; round < 5; round += 1) {
      const key = `race-${round}`;
      const results = await Promise.all(
        Array.from({ length: 50 }, () => store.incrementIfWithinLimit({ key, amount: 1, limit: 50, expireAt: expireAt() })),
      );
      expect(results.every((r) => r.allowed)).toBe(true);
      expect(await countOf(key)).toBe(50);
    }
  });
});

describe("duplicate-key handling", () => {
  it("denies (without throwing or incrementing) once exhausted: E11000 means 'no room'", async () => {
    const store = new MongoCounterStore(collectionsFor(t.db).usageCounters);
    for (let i = 0; i < 3; i += 1) {
      expect((await store.incrementIfWithinLimit({ key: "dup", amount: 1, limit: 3, expireAt: expireAt() })).allowed).toBe(true);
    }
    for (let i = 0; i < 5; i += 1) {
      expect((await store.incrementIfWithinLimit({ key: "dup", amount: 1, limit: 3, expireAt: expireAt() })).allowed).toBe(false);
    }
    expect(await countOf("dup")).toBe(3);
  });

  it("limit of 1: first allowed, rest denied", async () => {
    const store = new MongoCounterStore(collectionsFor(t.db).usageCounters);
    const results = await Promise.all(
      Array.from({ length: 20 }, () => store.incrementIfWithinLimit({ key: "one", amount: 1, limit: 1, expireAt: expireAt() })),
    );
    expect(results.filter((r) => r.allowed)).toHaveLength(1);
  });
});

describe("amount semantics (budgets)", () => {
  it("consumes only when the whole amount fits", async () => {
    const store = new MongoCounterStore(collectionsFor(t.db).usageCounters);
    const go = (amount: number) => store.incrementIfWithinLimit({ key: "budget", amount, limit: 100, expireAt: expireAt() });
    expect((await go(60)).allowed).toBe(true);
    expect((await go(60)).allowed).toBe(false); // would reach 120
    expect(await countOf("budget")).toBe(60);
    expect((await go(40)).allowed).toBe(true); // exactly 100
    expect((await go(1)).allowed).toBe(false);
    expect(await countOf("budget")).toBe(100);
  });

  it("denies an amount larger than the limit without creating a document", async () => {
    const store = new MongoCounterStore(collectionsFor(t.db).usageCounters);
    expect((await store.incrementIfWithinLimit({ key: "huge", amount: 500, limit: 100, expireAt: expireAt() })).allowed).toBe(false);
    expect(await countOf("huge")).toBeUndefined();
  });

  it("rejects invalid arguments", async () => {
    const store = new MongoCounterStore(collectionsFor(t.db).usageCounters);
    await expect(store.incrementIfWithinLimit({ key: "x", amount: 0, limit: 5, expireAt: expireAt() })).rejects.toBeInstanceOf(CounterStoreError);
    await expect(store.incrementIfWithinLimit({ key: "x", amount: 1, limit: 0, expireAt: expireAt() })).rejects.toBeInstanceOf(CounterStoreError);
  });
});

describe("database failures", () => {
  it("wraps unreachable-database errors in CounterStoreError", async () => {
    const dead = new MongoClient("mongodb://127.0.0.1:1", { serverSelectionTimeoutMS: 300, connectTimeoutMS: 300 });
    try {
      const store = new MongoCounterStore(collectionsFor(dead.db("x")).usageCounters, 2000);
      const started = Date.now();
      await expect(store.incrementIfWithinLimit({ key: "k", amount: 1, limit: 5, expireAt: expireAt() })).rejects.toBeInstanceOf(CounterStoreError);
      expect(Date.now() - started).toBeLessThan(5000);
    } finally {
      await dead.close();
    }
  });

  it("bounds latency with its own timeout", async () => {
    const slowCollection = {
      updateOne: () => new Promise(() => undefined), // never resolves
    } as unknown as Collection<UsageCounterDoc>;
    const store = new MongoCounterStore(slowCollection, 150);
    const started = Date.now();
    await expect(store.incrementIfWithinLimit({ key: "k", amount: 1, limit: 5, expireAt: expireAt() })).rejects.toBeInstanceOf(CounterStoreError);
    expect(Date.now() - started).toBeLessThan(1500);
  });
});

describe("expiry metadata", () => {
  it("stores expireAt on insert and has a TTL index on it", async () => {
    const store = new MongoCounterStore(collectionsFor(t.db).usageCounters);
    const at = new Date(Date.now() + 120_000);
    await store.incrementIfWithinLimit({ key: "ttl", amount: 1, limit: 5, expireAt: at });
    const doc = await collectionsFor(t.db).usageCounters.findOne({ _id: "ttl" });
    expect(doc?.expireAt.getTime()).toBe(at.getTime());
    const indexes = await t.db.collection("usageCounters").indexes();
    expect(indexes.find((i) => i.key.expireAt === 1)?.expireAfterSeconds).toBe(0);
  });
});
