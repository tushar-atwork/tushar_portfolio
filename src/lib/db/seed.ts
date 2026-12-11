import type { Db } from "mongodb";
import { collectionsFor } from "./collections.ts";
import {
  SCENE_NODE_IDS, profileDocSchema, projectDocSchema, settingsDocSchema,
  type ProfileDoc, type ProjectDoc, type SettingsDoc,
} from "./schemas.ts";

/**
 * Initial content. EVERYTHING is seeded as an unpublished draft with neutral
 * placeholder text. Nothing professional or company-related is published
 * without administrator approval; replace the placeholders in the admin CMS.
 *
 * Idempotent: uses $setOnInsert keyed by slug/_id, so re-running never
 * overwrites content an administrator has edited or published.
 */

const STARTER_PROJECTS = [
  { slug: "starter-project-1", title: "Starter Project 1" },
  { slug: "starter-project-2", title: "Starter Project 2" },
  { slug: "starter-project-3", title: "Starter Project 3" },
  { slug: "starter-project-4", title: "Starter Project 4" },
] as const;

const NODE_LAYOUT: Record<(typeof SCENE_NODE_IDS)[number], { label: string; position: [number, number, number] }> = {
  about: { label: "About", position: [-6, 2, 0] },
  work: { label: "Selected Work", position: [-3, -4, 2] },
  skills: { label: "Skills", position: [4, -3, -1] },
  experience: { label: "Experience", position: [6, 2, 1] },
  "ai-lab": { label: "AI Lab", position: [2, 5, -2] },
  contact: { label: "Contact", position: [0, -6, -3] },
};

export function buildStarterProject(
  entry: (typeof STARTER_PROJECTS)[number],
  order: number,
  now: Date,
): ProjectDoc {
  const doc = projectDocSchema.parse({
    slug: entry.slug,
    title: entry.title,
    summary: "Placeholder summary. Replace in the admin CMS.",
    problem: "",
    solution: "",
    myContribution: "",
    technologies: [],
    features: [],
    architectureOverview: "",
    order,
    status: "draft",
    publishedAt: null,
    adminNotes: "Seeded placeholder. Do not publish until content is approved.",
    createdAt: now,
    updatedAt: now,
  });
  assertDraft(doc);
  return doc;
}

/** Hard guard: the seed must never produce published content. */
export function assertDraft(doc: { status: string; publishedAt: Date | null }): void {
  if (doc.status !== "draft" || doc.publishedAt !== null) {
    throw new Error("Seed refused: seeded content must be an unpublished draft.");
  }
}

export function buildProfile(now: Date): ProfileDoc {
  const doc = profileDocSchema.parse({
    name: "Tushar",
    headline: "Placeholder headline",
    identity: "Placeholder professional identity",
    bio: "",
    status: "draft",
    publishedAt: null,
    createdAt: now,
    updatedAt: now,
  });
  assertDraft(doc);
  return { _id: "profile", ...doc };
}

export function buildSettings(now: Date): SettingsDoc {
  const doc = settingsDocSchema.parse({
    scene: {
      nodes: SCENE_NODE_IDS.map((id) => ({ id, ...NODE_LAYOUT[id] })),
    },
    seo: { siteTitle: "Tushar", description: "Portfolio of Tushar." },
    updatedAt: now,
  });
  return { _id: "settings", ...doc };
}

export async function seedDatabase(db: Db, now = new Date()): Promise<{ projects: number; profile: boolean; settings: boolean }> {
  const c = collectionsFor(db);

  let projects = 0;
  for (const [index, entry] of STARTER_PROJECTS.entries()) {
    const doc = buildStarterProject(entry, index, now);
    const result = await c.projects.updateOne({ slug: doc.slug }, { $setOnInsert: doc }, { upsert: true });
    projects += result.upsertedCount;
  }

  const profile = buildProfile(now);
  const { _id: profileId, ...profileFields } = profile;
  const profileResult = await c.profile.updateOne({ _id: profileId }, { $setOnInsert: profileFields }, { upsert: true });

  const settings = buildSettings(now);
  const { _id: settingsId, ...settingsFields } = settings;
  const settingsResult = await c.settings.updateOne({ _id: settingsId }, { $setOnInsert: settingsFields }, { upsert: true });

  return { projects, profile: profileResult.upsertedCount > 0, settings: settingsResult.upsertedCount > 0 };
}
