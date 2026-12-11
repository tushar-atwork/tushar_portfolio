import { randomBytes } from "node:crypto";
import { MongoClient, type Db } from "mongodb";

export function testMongoUri(): string {
  const uri = process.env.TEST_MONGO_URI;
  if (!uri) throw new Error("TEST_MONGO_URI missing: vitest globalSetup did not run");
  return uri;
}

export type TestDb = { client: MongoClient; db: Db; cleanup: () => Promise<void> };

/** Opens an isolated database (unique name) on the shared test mongod. */
export async function openTestDb(label: string): Promise<TestDb> {
  const client = new MongoClient(testMongoUri());
  await client.connect();
  const db = client.db(`t_${label}_${randomBytes(4).toString("hex")}`);
  return {
    client,
    db,
    cleanup: async () => {
      await db.dropDatabase();
      await client.close();
    },
  };
}