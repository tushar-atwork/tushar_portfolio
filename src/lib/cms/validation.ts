import { z } from "zod";
import {
  aiExperimentPublicShape, aiNotePublicShape, experiencePublicShape, profilePublicShape,
  liveSchema, assistantSchema, displaySchema, projectPublicShape, settingsDocSchema, settingsPublicShape, skillPublicShape, storySchema,
} from "../db/schemas.ts";
import type { EntityKey } from "./entities.ts";

/**
 * Server-side validation for every CMS write. Rules:
 *  - strict: unknown or private fields (status, publishedAt, createdAt, _id,
 *    ...) are rejected, so a client can never set them through an edit;
 *  - image fields are not editable here (Phase 5) and are never touched;
 *  - an update is validated as (existing values + changes) and only the
 *    changed keys are written, so partial edits cannot wipe other fields;
 *  - clearable optional fields are removed when sent empty.
 */

export type Issue = { path: string; message: string };
export type WriteTarget = {
  schema: z.ZodType<Record<string, unknown>>;
  keys: string[];
  clearable: string[];
};
export type PreparedWrite =
  | { ok: true; data: Record<string, unknown>; set: Record<string, unknown>; unset: string[]; changedFields: string[] }
  | { ok: false; issues: Issue[] };

const adminNotes = { adminNotes: z.string().max(5000).default("") };

function omit<T extends Record<string, unknown>>(shape: T, ...keys: string[]): Record<string, unknown> {
  return Object.fromEntries(Object.entries(shape).filter(([k]) => !keys.includes(k)));
}
const strict = (shape: Record<string, unknown>) => z.strictObject(shape as z.ZodRawShape);

const experienceSchema = strict({ ...experiencePublicShape, ...adminNotes }).superRefine((v, ctx) => {
  const { startDate, endDate } = v as { startDate: string; endDate?: string };
  if (endDate && endDate < startDate) ctx.addIssue({ code: "custom", path: ["endDate"], message: "End must not be before start" });
});

function target(schema: z.ZodType<Record<string, unknown>>, shapeKeys: string[], clearable: string[]): WriteTarget {
  return { schema, keys: [...shapeKeys, "adminNotes"], clearable };
}

export const WRITE_TARGETS: Record<EntityKey | "profile", WriteTarget> = {
  projects: target(
    strict({ ...omit(projectPublicShape, "screenshots"), ...adminNotes }) as never,
    Object.keys(omit(projectPublicShape, "screenshots")), ["liveUrl", "githubUrl"],
  ),
  "ai-lab": target(
    strict({ ...omit(aiExperimentPublicShape, "media"), ...adminNotes }) as never,
    Object.keys(omit(aiExperimentPublicShape, "media")), ["demoUrl", "repoUrl"],
  ),
  skills: target(strict({ ...skillPublicShape, ...adminNotes }) as never, Object.keys(skillPublicShape), ["level"]),
  experience: target(experienceSchema as never, Object.keys(experiencePublicShape), ["location", "endDate"]),
  notes: target(
    strict({ ...aiNotePublicShape, approvedForPublicChat: z.boolean().default(false), ...adminNotes }) as never,
    [...Object.keys(aiNotePublicShape), "approvedForPublicChat"], [],
  ),
  profile: target(
    strict({ ...omit(profilePublicShape, "avatar"), ...adminNotes }) as never,
    Object.keys(omit(profilePublicShape, "avatar")), ["location"],
  ),
};

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function toIssues(error: z.ZodError): Issue[] {
  return error.issues.map((i) => ({ path: i.path.join("."), message: i.message }));
}

/** seo is merged key by key so the Cloudinary OG image id (Phase 5) survives text edits. */
function mergeSeo(existing: unknown, incoming: unknown): Record<string, unknown> | null {
  if (!isPlainObject(incoming)) return null;
  const merged: Record<string, unknown> = isPlainObject(existing) ? { ...existing } : {};
  for (const key of ["title", "description"] as const) {
    if (!(key in incoming)) continue;
    const value = incoming[key];
    if (value === "" || value === null || value === undefined) delete merged[key];
    else merged[key] = value;
  }
  return merged;
}

/**
 * Validates a create (existing = null) or an update.
 * Returns the full parsed data (for create) and the minimal $set / $unset (for update).
 */
export function prepareWrite(
  entity: EntityKey | "profile",
  existing: Record<string, unknown> | null,
  body: unknown,
): PreparedWrite {
  if (!isPlainObject(body)) return { ok: false, issues: [{ path: "", message: "Body must be a JSON object" }] };
  const { schema, keys, clearable } = WRITE_TARGETS[entity];

  const cleaned: Record<string, unknown> = {};
  const unset: string[] = [];
  for (const [key, value] of Object.entries(body)) {
    if (clearable.includes(key) && (value === null || value === "")) unset.push(key);
    else if (key === "seo") {
      const merged = mergeSeo(existing?.seo, value);
      if (merged === null) return { ok: false, issues: [{ path: "seo", message: "Expected an object" }] };
      cleaned.seo = merged;
    } else cleaned[key] = value;
  }

  const base: Record<string, unknown> = {};
  if (existing) for (const key of keys) if (key in existing && !unset.includes(key)) base[key] = existing[key];
  const parsed = schema.safeParse({ ...base, ...cleaned });
  if (!parsed.success) return { ok: false, issues: toIssues(parsed.error) };

  const set: Record<string, unknown> = {};
  for (const key of Object.keys(cleaned)) set[key] = parsed.data[key];
  return { ok: true, data: parsed.data, set, unset, changedFields: [...Object.keys(set), ...unset] };
}

// ---------- settings ----------
const uniqueNodes = settingsPublicShape.scene.superRefine((scene, ctx) => {
  const ids = scene.nodes.map((n) => n.id);
  if (new Set(ids).size !== ids.length) ctx.addIssue({ code: "custom", path: ["nodes"], message: "Node ids must be unique" });
});
const SETTINGS_SECTIONS = {
  defaultTheme: settingsPublicShape.defaultTheme,
  scene: uniqueNodes,
  seo: settingsPublicShape.seo,
  chat: settingsDocSchema.shape.chat,
  story: storySchema,
  live: liveSchema,
  assistant: assistantSchema,
  display: displaySchema,
} as const;
export type SettingsSection = keyof typeof SETTINGS_SECTIONS;

export type PreparedSettings =
  | { ok: true; set: Record<string, unknown>; changedFields: string[] }
  | { ok: false; issues: Issue[] };

/** Each provided section replaces the stored one (seo keeps its image id). */
export function prepareSettingsUpdate(existing: Record<string, unknown> | null, body: unknown): PreparedSettings {
  if (!isPlainObject(body) || Object.keys(body).length === 0) {
    return { ok: false, issues: [{ path: "", message: "Body must be a non-empty JSON object" }] };
  }
  const set: Record<string, unknown> = {};
  const issues: Issue[] = [];
  for (const [key, value] of Object.entries(body)) {
    if (!(key in SETTINGS_SECTIONS)) {
      issues.push({ path: key, message: "Unrecognized field" });
      continue;
    }
    let input = value;
    if (key === "seo" && isPlainObject(value) && isPlainObject(existing?.seo)) {
      input = { ...value, ...(existing.seo.ogImagePublicId ? { ogImagePublicId: existing.seo.ogImagePublicId } : {}) };
    }
    const parsed = SETTINGS_SECTIONS[key as SettingsSection].safeParse(input);
    if (parsed.success) set[key] = parsed.data;
    else issues.push(...toIssues(parsed.error).map((i) => ({ ...i, path: i.path ? `${key}.${i.path}` : key })));
  }
  if (issues.length) return { ok: false, issues };
  return { ok: true, set, changedFields: Object.keys(set) };
}
