import "server-only";
import { z } from "zod";
import type { Db } from "mongodb";
import { captureException } from "../monitoring.ts";
import { getDb } from "../db/client.ts";
import { collectionsFor, type Collections } from "../db/collections.ts";
import {
  aiExperimentListItemSchema, aiExperimentListShape, aiExperimentPublicSchema, aiExperimentPublicShape,
  aiNotePublicSchema, aiNotePublicShape, experiencePublicSchema, experiencePublicShape,
  profilePublicSchema, profilePublicShape, projectListItemSchema, projectListShape,
  projectPublicSchema, projectPublicShape, projectionOf, settingsPublicSchema, settingsPublicShape,
  skillPublicSchema, skillPublicShape,
  type AiExperimentListItem, type AiExperimentPublic, type AiNotePublic, type ExperiencePublic,
  type ProfilePublic, type ProjectListItem, type ProjectPublic, type SettingsPublic, type SkillPublic,
} from "../db/schemas.ts";

/**
 * PUBLISHED-ONLY DATA ACCESS LAYER.
 *
 * This is the only module the public site and the chatbot may use to read
 * content. Guarantees, enforced here and covered by leakage tests:
 *  - every query filters `status: "published"` (notes also require
 *    `approvedForPublicChat: true`);
 *  - projections are derived from the PUBLIC field shapes, so private fields
 *    (adminNotes, status, timestamps, chat limits...) are never fetched;
 *  - results are re-parsed through the public Zod schemas, which strip any
 *    unknown key as defense in depth;
 *  - sessions, audit logs, contact messages and usage counters have NO
 *    accessor here at all.
 *
 * ESLint forbids importing ../db/* or ../data/admin* from public code.
 * Every function takes an optional `db` for testing; production callers omit it.
 */

// Public types for pages (type-only: no runtime export, so the public API surface is unchanged).
export type {
  AiExperimentListItem, AiExperimentPublic, AiNotePublic, ExperiencePublic, ProfilePublic,
  ProjectListItem, ProjectPublic, SettingsPublic, SkillPublic,
} from "../db/schemas.ts";

export const MAX_PAGE_SIZE = 50;
export const DEFAULT_PAGE_SIZE = 12;

export type Page<T> = { items: T[]; page: number; pageSize: number; hasMore: boolean };
export type PageOptions = { page?: number; pageSize?: number };

function clampPage({ page = 1, pageSize = DEFAULT_PAGE_SIZE }: PageOptions) {
  const safePage = Number.isFinite(page) ? Math.max(1, Math.floor(page)) : 1;
  const safeSize = Number.isFinite(pageSize)
    ? Math.min(MAX_PAGE_SIZE, Math.max(1, Math.floor(pageSize)))
    : DEFAULT_PAGE_SIZE;
  return { page: safePage, pageSize: safeSize };
}

async function cols(db?: Db): Promise<Collections> {
  return collectionsFor(db ?? (await getDb()));
}

/**
 * One malformed stored record must not take the whole site down. Invalid
 * records are dropped from the output and reported to monitoring (field paths
 * only, never values). Output is always schema-valid public data.
 */
function parseOne<T>(schema: z.ZodType<T>, doc: unknown, area: string): T | null {
  const r = schema.safeParse(doc);
  if (r.success) return r.data;
  captureException(new Error("invalid_public_record"), { area, paths: r.error.issues.map((i) => i.path.join(".")) });
  return null;
}
function parseMany<T>(schema: z.ZodType<T>, docs: unknown[], area: string): T[] {
  return docs.flatMap((d) => {
    const v = parseOne(schema, d, area);
    return v === null ? [] : [v];
  });
}

const isHttpUrl = (v: unknown): boolean => {
  if (typeof v !== "string") return false;
  try {
    const p = new URL(v).protocol;
    return p === "https:" || p === "http:";
  } catch {
    return false;
  }
};
/** Removes only the invalid URL fields (and bad social links) so the rest of the record still shows. */
function dropBadUrls<T extends Record<string, unknown>>(doc: T, keys: string[]): T {
  const out: Record<string, unknown> = { ...doc };
  for (const k of keys) if (k in out && !isHttpUrl(out[k])) delete out[k];
  if (Array.isArray(out.socialLinks)) {
    out.socialLinks = out.socialLinks.filter((l) => typeof l === "object" && l !== null && isHttpUrl((l as { url?: unknown }).url));
  }
  return out as T;
}

const PUBLISHED = { status: "published" } as const;
const SORT_ORDER = { order: 1, _id: 1 } as const;

// ---------- Profile / Settings ----------
export async function getPublishedProfile(db?: Db): Promise<ProfilePublic | null> {
  const doc = await (await cols(db)).profile.findOne(
    { _id: "profile", ...PUBLISHED },
    { projection: projectionOf(profilePublicShape) },
  );
  return doc ? parseOne(profilePublicSchema, dropBadUrls(doc, []), "public-profile") : null;
}

/** Settings has no draft state; only the public shape is ever projected. */
export async function getPublicSettings(db?: Db): Promise<SettingsPublic | null> {
  const doc = await (await cols(db)).settings.findOne(
    { _id: "settings" },
    { projection: projectionOf(settingsPublicShape) },
  );
  return doc ? parseOne(settingsPublicSchema, doc, "public-settings") : null;
}

// ---------- Projects ----------
export async function listPublishedProjects(
  options: PageOptions & { featuredOnly?: boolean } = {},
  db?: Db,
): Promise<Page<ProjectListItem>> {
  const { page, pageSize } = clampPage(options);
  const filter = { ...PUBLISHED, ...(options.featuredOnly ? { featured: true } : {}) };
  const docs = await (await cols(db)).projects
    .find(filter, { projection: projectionOf(projectListShape) })
    .sort(SORT_ORDER)
    .skip((page - 1) * pageSize)
    .limit(pageSize + 1)
    .toArray();
  return {
    items: parseMany(projectListItemSchema, docs.slice(0, pageSize), "public-projects"),
    page,
    pageSize,
    hasMore: docs.length > pageSize,
  };
}

export async function getPublishedProjectBySlug(slug: string, db?: Db): Promise<ProjectPublic | null> {
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  const doc = await (await cols(db)).projects.findOne(
    { slug, ...PUBLISHED },
    { projection: projectionOf(projectPublicShape) },
  );
  return doc ? parseOne(projectPublicSchema, dropBadUrls(doc, ["liveUrl", "githubUrl"]), "public-project") : null;
}

export async function listPublishedProjectSlugs(db?: Db): Promise<string[]> {
  const docs = await (await cols(db)).projects
    .find(PUBLISHED, { projection: { _id: 0, slug: 1 } })
    .sort(SORT_ORDER)
    .limit(500)
    .toArray();
  return docs.map((d) => d.slug);
}

// ---------- Skills / Experience ----------
export async function listPublishedSkills(db?: Db): Promise<SkillPublic[]> {
  const docs = await (await cols(db)).skills
    .find(PUBLISHED, { projection: projectionOf(skillPublicShape) })
    .sort({ category: 1, ...SORT_ORDER })
    .limit(200)
    .toArray();
  return parseMany(skillPublicSchema, docs, "public-skills");
}

export async function listPublishedExperience(db?: Db): Promise<ExperiencePublic[]> {
  const docs = await (await cols(db)).experience
    .find(PUBLISHED, { projection: projectionOf(experiencePublicShape) })
    .sort(SORT_ORDER)
    .limit(100)
    .toArray();
  return parseMany(experiencePublicSchema, docs, "public-experience");
}

// ---------- AI Lab ----------
export async function listPublishedAiExperiments(
  options: PageOptions & { featuredOnly?: boolean } = {},
  db?: Db,
): Promise<Page<AiExperimentListItem>> {
  const { page, pageSize } = clampPage(options);
  const filter = { ...PUBLISHED, ...(options.featuredOnly ? { featured: true } : {}) };
  const docs = await (await cols(db)).aiExperiments
    .find(filter, { projection: projectionOf(aiExperimentListShape) })
    .sort(SORT_ORDER)
    .skip((page - 1) * pageSize)
    .limit(pageSize + 1)
    .toArray();
  return {
    items: parseMany(aiExperimentListItemSchema, docs.slice(0, pageSize), "public-ai-lab"),
    page,
    pageSize,
    hasMore: docs.length > pageSize,
  };
}

export async function getPublishedAiExperimentBySlug(slug: string, db?: Db): Promise<AiExperimentPublic | null> {
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  const doc = await (await cols(db)).aiExperiments.findOne(
    { slug, ...PUBLISHED },
    { projection: projectionOf(aiExperimentPublicShape) },
  );
  return doc ? parseOne(aiExperimentPublicSchema, dropBadUrls(doc, ["demoUrl", "repoUrl"]), "public-ai-experiment") : null;
}

export async function listPublishedAiExperimentSlugs(db?: Db): Promise<string[]> {
  const docs = await (await cols(db)).aiExperiments
    .find(PUBLISHED, { projection: { _id: 0, slug: 1 } })
    .sort(SORT_ORDER)
    .limit(500)
    .toArray();
  return docs.map((d) => d.slug);
}

// ---------- AI notes (chatbot only) ----------
/**
 * Notes are returned only when BOTH published AND explicitly approved for
 * public chatbot use. An optional text query narrows results; the limit is
 * capped so the chatbot never receives an unbounded set.
 */
export async function listApprovedAiNotes(
  options: { query?: string; limit?: number } = {},
  db?: Db,
): Promise<AiNotePublic[]> {
  const limit = Math.min(10, Math.max(1, Math.floor(options.limit ?? 5)));
  const query = options.query?.trim().slice(0, 200);
  const filter = {
    ...PUBLISHED,
    approvedForPublicChat: true,
    ...(query ? { $text: { $search: query } } : {}),
  };
  const docs = await (await cols(db)).aiNotes
    .find(filter, { projection: projectionOf(aiNotePublicShape) })
    .limit(limit)
    .toArray();
  return parseMany(aiNotePublicSchema, docs, "public-ai-notes");
}
