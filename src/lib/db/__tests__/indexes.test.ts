import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { COLLECTION_NAMES, collectionsFor } from "../collections";
import { INDEXES, ensureIndexes } from "../indexes";
import { openTestDb, type TestDb } from "../../../test/mongo";

let t: TestDb;
beforeAll(async () => {
  t = await openTestDb("indexes");
  await ensureIndexes(t.db);
});
afterAll(async () => {
  await t.cleanup();
});

describe("collections and indexes", () => {
  it("defines all 11 collections", () => {
    expect(Object.keys(COLLECTION_NAMES)).toHaveLength(11);
    expect(Object.keys(INDEXES).sort()).toEqual(Object.keys(COLLECTION_NAMES).sort());
  });

  it("ensureIndexes is idempotent", async () => {
    await expect(ensureIndexes(t.db)).resolves.toBeUndefined();
  });

  it("creates every declared index", async () => {
    for (const [key, defs] of Object.entries(INDEXES)) {
      if (!defs.length) continue;
      const existing = (await t.db.collection(COLLECTION_NAMES[key as keyof typeof COLLECTION_NAMES]).indexes()).map((i) => i.name);
      for (const def of defs) expect(existing, `${key}.${def.name}`).toContain(def.name);
    }
  });

  it("uses TTL indexes ONLY on adminSessions and usageCounters (content never expires)", async () => {
    const withTtl: string[] = [];
    for (const name of Object.values(COLLECTION_NAMES)) {
      const indexes = await t.db.collection(name).indexes();
      if (indexes.some((i) => i.expireAfterSeconds !== undefined)) withTtl.push(name);
    }
    expect(withTtl.sort()).toEqual(["adminSessions", "usageCounters"]);
  });

  it("enforces unique project and experiment slugs", async () => {
    const c = collectionsFor(t.db);
    const base = { title: "T", summary: "s", status: "draft" as const, createdAt: new Date(), updatedAt: new Date() };
    await c.projects.insertOne({ ...base, slug: "dup" } as never);
    await expect(c.projects.insertOne({ ...base, slug: "dup" } as never)).rejects.toMatchObject({ code: 11000 });
    await c.aiExperiments.insertOne({ ...base, slug: "dup" } as never);
    await expect(c.aiExperiments.insertOne({ ...base, slug: "dup" } as never)).rejects.toMatchObject({ code: 11000 });
  });

  it("enforces single-use contact confirmation tokens and unique session IDs", async () => {
    const c = collectionsFor(t.db);
    const msg = { name: "n", email: "a@b.co", message: "m", status: "new" as const, confirmJti: "j".repeat(20), createdAt: new Date() };
    await c.contactMessages.insertOne({ ...msg });
    await expect(c.contactMessages.insertOne({ ...msg })).rejects.toMatchObject({ code: 11000 });
    const s = { jti: "s".repeat(20), csrfHash: "0".repeat(64), createdAt: new Date(), lastSeenAt: new Date(), expiresAt: new Date() };
    await c.adminSessions.insertOne({ ...s });
    await expect(c.adminSessions.insertOne({ ...s })).rejects.toMatchObject({ code: 11000 });
  });

  it("supports text search on projects, AI experiments and notes", async () => {
    const c = collectionsFor(t.db);
    const now = new Date();
    await c.aiNotes.insertOne({ title: "Latency", content: "Rust microservice tuning", tags: [], status: "published", approvedForPublicChat: true, publishedAt: now, adminNotes: "", createdAt: now, updatedAt: now });
    expect(await c.aiNotes.countDocuments({ $text: { $search: "rust" } })).toBe(1);
  });
});