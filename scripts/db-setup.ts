// Usage: npm run db:setup           -> create/verify indexes
//        npm run db:setup -- --seed -> also insert starter DRAFT content (idempotent)
import { closeMongoClient, getDb } from "../src/lib/db/client.ts";
import { ensureIndexes } from "../src/lib/db/indexes.ts";
import { seedDatabase } from "../src/lib/db/seed.ts";

try {
  const db = await getDb();
  await ensureIndexes(db);
  console.log(`Indexes ensured on database "${db.databaseName}".`);
  if (process.argv.includes("--seed")) {
    const result = await seedDatabase(db);
    console.log("Seeded (all drafts, existing records untouched):", result);
  }
} catch (error) {
  console.error("db:setup failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await closeMongoClient();
}