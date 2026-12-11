import type { Db, IndexDescription } from "mongodb";
import { COLLECTION_NAMES } from "./collections.ts";

/**
 * Index definitions for all collections. Idempotent: `ensureIndexes` can be
 * run on every deploy. TTL indexes exist ONLY on genuinely temporary data
 * (adminSessions, usageCounters). Content collections never expire.
 */
export const INDEXES: Record<keyof typeof COLLECTION_NAMES, IndexDescription[]> = {
  profile: [],
  settings: [],
  projects: [
    { key: { slug: 1 }, name: "slug_unique", unique: true },
    { key: { status: 1, order: 1 }, name: "status_order" },
    { key: { status: 1, featured: -1, order: 1 }, name: "status_featured_order" },
    {
      key: { title: "text", summary: "text", technologies: "text", features: "text" },
      name: "project_text",
      weights: { title: 10, technologies: 5, summary: 3, features: 1 },
    },
  ],
  skills: [
    { key: { status: 1, order: 1 }, name: "status_order" },
    { key: { status: 1, category: 1, order: 1 }, name: "status_category_order" },
  ],
  experience: [{ key: { status: 1, order: 1 }, name: "status_order" }],
  aiExperiments: [
    { key: { slug: 1 }, name: "slug_unique", unique: true },
    { key: { status: 1, order: 1 }, name: "status_order" },
    { key: { status: 1, featured: -1, order: 1 }, name: "status_featured_order" },
    {
      key: { title: "text", summary: "text", description: "text", technologies: "text" },
      name: "experiment_text",
      weights: { title: 10, technologies: 5, summary: 3, description: 1 },
    },
  ],
  aiNotes: [
    { key: { status: 1, approvedForPublicChat: 1 }, name: "status_approved" },
    {
      key: { title: "text", content: "text", tags: "text" },
      name: "note_text",
      weights: { title: 10, tags: 5, content: 1 },
    },
  ],
  adminSessions: [
    { key: { jti: 1 }, name: "jti_unique", unique: true },
    { key: { expiresAt: 1 }, name: "expires_ttl", expireAfterSeconds: 0 },
  ],
  auditLogs: [
    { key: { createdAt: -1 }, name: "created_desc" },
    { key: { entityType: 1, entityId: 1, createdAt: -1 }, name: "entity_created" },
  ],
  contactMessages: [
    { key: { createdAt: -1 }, name: "created_desc" },
    { key: { status: 1, createdAt: -1 }, name: "status_created" },
    {
      // Blocks replay of a confirmation token (single use).
      key: { confirmJti: 1 },
      name: "confirm_jti_unique",
      unique: true,
      partialFilterExpression: { confirmJti: { $type: "string" } },
    },
  ],
  usageCounters: [{ key: { expireAt: 1 }, name: "expire_ttl", expireAfterSeconds: 0 }],
};

/** Creates all 11 collections (if missing) and their indexes. Safe to re-run. */
export async function ensureIndexes(db: Db): Promise<void> {
  const existing = new Set((await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name));
  for (const [key, indexes] of Object.entries(INDEXES)) {
    const name = COLLECTION_NAMES[key as keyof typeof COLLECTION_NAMES];
    if (!existing.has(name)) await db.createCollection(name);
    if (indexes.length > 0) await db.collection(name).createIndexes(indexes);
  }
}
