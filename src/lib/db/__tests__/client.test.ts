import { afterEach, describe, expect, it, vi } from "vitest";
import { testMongoUri } from "../../../test/mongo";
import { CLIENT_OPTIONS, closeMongoClient, getDb, getMongoClient } from "../client";

afterEach(async () => {
  vi.unstubAllEnvs();
  await closeMongoClient();
});

describe("MongoDB client reuse", () => {
  it("returns the same client across calls (one pool per instance)", async () => {
    vi.stubEnv("MONGODB_URI", testMongoUri());
    const [a, b] = await Promise.all([getMongoClient(), getMongoClient()]);
    expect(a).toBe(b);
    expect(await getMongoClient()).toBe(a);
    expect(await getDb()).toBeDefined();
  });

  it("uses a small, bounded pool suitable for serverless", () => {
    expect(CLIENT_OPTIONS.maxPoolSize).toBeLessThanOrEqual(10);
    expect(CLIENT_OPTIONS.serverSelectionTimeoutMS).toBeLessThanOrEqual(10_000);
  });

  it("does not cache a failed connection: the next call retries and can succeed", async () => {
    vi.stubEnv("MONGODB_URI", "mongodb://127.0.0.1:1/?serverSelectionTimeoutMS=300&connectTimeoutMS=300");
    // CLIENT_OPTIONS wins over URI options, so allow its full timeout.
    await expect(getMongoClient()).rejects.toThrow();
    vi.stubEnv("MONGODB_URI", testMongoUri());
    const client = await getMongoClient();
    expect(await client.db("admin").command({ ping: 1 })).toMatchObject({ ok: 1 });
  }, 20_000);

  it("fails with a names-only configuration error when the URI is missing", async () => {
    vi.stubEnv("MONGODB_URI", "");
    expect(() => getMongoClient()).toThrow(/MONGODB_URI/);
  });
});