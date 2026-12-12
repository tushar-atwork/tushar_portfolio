import { z } from "zod";
import { CHAPTER_IDS, type ChapterId } from "../story/config.ts";

/**
 * Single source of truth for all 11 collections.
 *
 * Public/private separation is structural: every public-facing model defines a
 * `*PublicShape` (the ONLY fields a visitor or the chatbot may ever see) and a
 * full `*DocSchema` that extends it with private fields. Public queries derive
 * their MongoDB projection from the public shape's keys and re-parse results
 * through the public schema, so a private field cannot leak by accident.
 *
 * NOTE: this file is executed directly by Node (type stripping) in scripts:
 * no enums, namespaces, or constructor parameter properties.
 */

// ---------- shared ----------
export const statusSchema = z.enum(["draft", "published"]);
export type Status = z.infer<typeof statusSchema>;

const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "lowercase letters, digits and hyphens").max(80);
const shortText = z.string().trim().min(1).max(200);
const longText = z.string().trim().max(5000);
// http(s) only: z.url() alone accepts javascript:, data: and similar, which would be stored XSS in href attributes.
const url = z.url({ protocol: /^https?$/ }).max(500);

const imageSchema = z.object({
  publicId: z.string().min(1).max(300), // Cloudinary public ID, never a credential
  alt: z.string().trim().max(300),
  caption: z.string().trim().max(300).optional(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
});

const seoSchema = z.object({
  title: z.string().trim().max(70).optional(),
  description: z.string().trim().max(200).optional(),
  ogImagePublicId: z.string().max(300).optional(),
});

/** Private bookkeeping shared by editable content models. */
const contentPrivate = {
  status: statusSchema.default("draft"),
  publishedAt: z.date().nullable().default(null),
  adminNotes: z.string().max(5000).default(""), // PRIVATE: never public
  createdAt: z.date(),
  updatedAt: z.date(),
};

// ---------- 1. Profile (singleton, _id "profile") ----------
export const profilePublicShape = {
  name: shortText,
  headline: shortText,
  identity: z.string().trim().max(300), // professional identity line
  bio: longText,
  avatar: imageSchema.optional(),
  location: z.string().trim().max(120).optional(),
  socialLinks: z.array(z.object({ label: shortText, url })).max(12).default([]),
};
export const profilePublicSchema = z.object(profilePublicShape);
export const profileDocSchema = z.object({ ...profilePublicShape, ...contentPrivate });
export type ProfileDoc = z.infer<typeof profileDocSchema> & { _id: "profile" };
export type ProfilePublic = z.infer<typeof profilePublicSchema>;

// ---------- 2. Project ----------
export const projectPublicShape = {
  slug,
  title: shortText,
  summary: z.string().trim().max(500),
  problem: longText,
  solution: longText,
  myContribution: longText,
  technologies: z.array(shortText).max(40).default([]),
  features: z.array(z.string().trim().max(300)).max(40).default([]),
  architectureOverview: longText,
  screenshots: z.array(imageSchema).max(20).default([]),
  liveUrl: url.optional(),
  githubUrl: url.optional(),
  featured: z.boolean().default(false),
  order: z.number().int().default(0),
  seo: seoSchema.default({}),
};
export const projectPublicSchema = z.object(projectPublicShape);
export const projectDocSchema = z.object({ ...projectPublicShape, ...contentPrivate });
export type ProjectDoc = z.infer<typeof projectDocSchema>;
export type ProjectPublic = z.infer<typeof projectPublicSchema>;

/** Lightweight list-view fields (no long-form text). */
export const projectListShape = {
  slug: projectPublicShape.slug,
  title: projectPublicShape.title,
  summary: projectPublicShape.summary,
  technologies: projectPublicShape.technologies,
  screenshots: projectPublicShape.screenshots,
  featured: projectPublicShape.featured,
  order: projectPublicShape.order,
};
export const projectListItemSchema = z.object(projectListShape);
export type ProjectListItem = z.infer<typeof projectListItemSchema>;

// ---------- 3. Skill ----------
export const skillPublicShape = {
  name: shortText,
  category: shortText,
  level: z.number().int().min(1).max(5).optional(),
  order: z.number().int().default(0),
};
export const skillPublicSchema = z.object(skillPublicShape);
export const skillDocSchema = z.object({ ...skillPublicShape, ...contentPrivate });
export type SkillDoc = z.infer<typeof skillDocSchema>;
export type SkillPublic = z.infer<typeof skillPublicSchema>;

// ---------- 4. Experience ----------
const yearMonth = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "YYYY-MM");
export const experiencePublicShape = {
  role: shortText,
  organization: shortText,
  location: z.string().trim().max(120).optional(),
  startDate: yearMonth,
  endDate: yearMonth.optional(),
  current: z.boolean().default(false),
  summary: z.string().trim().max(1000),
  highlights: z.array(z.string().trim().max(400)).max(20).default([]),
  order: z.number().int().default(0),
};
export const experiencePublicSchema = z.object(experiencePublicShape);
export const experienceDocSchema = z.object({ ...experiencePublicShape, ...contentPrivate });
export type ExperienceDoc = z.infer<typeof experienceDocSchema>;
export type ExperiencePublic = z.infer<typeof experiencePublicSchema>;

// ---------- 5. AiExperiment (AI Lab) ----------
export const aiExperimentPublicShape = {
  slug,
  title: shortText,
  summary: z.string().trim().max(500),
  description: longText,
  technologies: z.array(shortText).max(40).default([]),
  demoUrl: url.optional(),
  repoUrl: url.optional(),
  media: z.array(imageSchema).max(20).default([]),
  featured: z.boolean().default(false),
  order: z.number().int().default(0),
  seo: seoSchema.default({}),
};
export const aiExperimentPublicSchema = z.object(aiExperimentPublicShape);
export const aiExperimentDocSchema = z.object({ ...aiExperimentPublicShape, ...contentPrivate });
export type AiExperimentDoc = z.infer<typeof aiExperimentDocSchema>;
export type AiExperimentPublic = z.infer<typeof aiExperimentPublicSchema>;

export const aiExperimentListShape = {
  slug: aiExperimentPublicShape.slug,
  title: aiExperimentPublicShape.title,
  summary: aiExperimentPublicShape.summary,
  technologies: aiExperimentPublicShape.technologies,
  media: aiExperimentPublicShape.media,
  featured: aiExperimentPublicShape.featured,
  order: aiExperimentPublicShape.order,
};
export const aiExperimentListItemSchema = z.object(aiExperimentListShape);
export type AiExperimentListItem = z.infer<typeof aiExperimentListItemSchema>;

// ---------- 6. Settings (singleton, _id "settings") ----------
export const SCENE_NODE_IDS = ["about", "work", "skills", "experience", "ai-lab", "contact"] as const;
export const sceneNodeSchema = z.object({
  id: z.enum(SCENE_NODE_IDS),
  label: shortText,
  position: z.tuple([z.number(), z.number(), z.number()]),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  enabled: z.boolean().default(true),
});
/** Optional overrides for the home page story text. Anything left out uses the built-in default. */
const storyChapterSchema = z.strictObject({
  title: z.string().trim().max(80).optional(),
  caption: z.string().trim().max(300).optional(),
});
export const storySchema = z.strictObject({
  siteTitle: z.string().trim().max(120).optional(),
  closingLine: z.string().trim().max(300).optional(),
  prepActivities: z.array(z.string().trim().min(1).max(120)).max(8).optional(),
  chapters: z
    .strictObject(Object.fromEntries(CHAPTER_IDS.map((id) => [id, storyChapterSchema.optional()])) as Record<ChapterId, z.ZodOptional<typeof storyChapterSchema>>)
    .optional(),
});

export const settingsPublicShape = {
  story: storySchema.optional(),
  defaultTheme: z.enum(["system", "light", "dark"]).default("system"),
  scene: z.object({
    nodes: z.array(sceneNodeSchema).min(1).max(12),
    cameraDistance: z.number().positive().default(12),
    cameraFov: z.number().min(20).max(100).default(55),
    starCount: z.number().int().min(0).max(5000).default(800),
  }),
  seo: z.object({
    siteTitle: shortText,
    description: z.string().trim().max(200),
    ogImagePublicId: z.string().max(300).optional(),
  }),
};
// A malformed stored story falls back to the defaults instead of discarding the rest of the settings.
export const settingsPublicSchema = z.object({ ...settingsPublicShape, story: storySchema.optional().catch(undefined) });
export const settingsDocSchema = z.object({
  ...settingsPublicShape,
  // PRIVATE: abuse and cost controls
  chat: z
    .object({
      enabled: z.boolean().default(true),
      maxInputChars: z.number().int().positive().default(500),
      maxOutputTokens: z.number().int().positive().default(600),
      historyLimit: z.number().int().positive().default(8),
      perIpPerHour: z.number().int().positive().default(20),
      dailyRequestBudget: z.number().int().positive().default(500),
      dailyTokenBudget: z.number().int().positive().default(400_000),
    })
    .default({
      enabled: true,
      maxInputChars: 500,
      maxOutputTokens: 600,
      historyLimit: 8,
      perIpPerHour: 20,
      dailyRequestBudget: 500,
      dailyTokenBudget: 400_000,
    }),
  updatedAt: z.date(),
});
export type SettingsDoc = z.infer<typeof settingsDocSchema> & { _id: "settings" };
export type SettingsPublic = z.infer<typeof settingsPublicSchema>;

// ---------- 7. AINote ----------
export const aiNotePublicShape = {
  title: shortText,
  content: z.string().trim().min(1).max(4000),
  tags: z.array(z.string().trim().max(40)).max(20).default([]),
};
export const aiNotePublicSchema = z.object(aiNotePublicShape);
export const aiNoteDocSchema = z.object({
  ...aiNotePublicShape,
  status: statusSchema.default("draft"),
  /** Explicit opt-in: a note is chatbot-visible only if published AND approved. */
  approvedForPublicChat: z.boolean().default(false),
  publishedAt: z.date().nullable().default(null),
  adminNotes: z.string().max(5000).default(""),
  createdAt: z.date(),
  updatedAt: z.date(),
});
export type AiNoteDoc = z.infer<typeof aiNoteDocSchema>;
export type AiNotePublic = z.infer<typeof aiNotePublicSchema>;

// ---------- 8. AdminSession (private, TTL) ----------
export const adminSessionDocSchema = z.object({
  jti: z.string().min(16).max(128),
  userAgentHash: z.string().length(64).optional(),
  createdAt: z.date(),
  lastSeenAt: z.date(),
  expiresAt: z.date(), // TTL index
});
export type AdminSessionDoc = z.infer<typeof adminSessionDocSchema>;

// ---------- 9. AuditLog (private) ----------
export const AUDIT_ACTIONS = [
  "create", "update", "publish", "unpublish", "delete", "restore",
  "login", "logout", "login_failed", "revoke_sessions", "settings_change",
] as const;
export const AUDIT_ENTITIES = [
  "profile", "project", "skill", "experience", "aiExperiment", "settings",
  "aiNote", "contactMessage", "session",
] as const;
export const auditLogDocSchema = z.object({
  action: z.enum(AUDIT_ACTIONS),
  entityType: z.enum(AUDIT_ENTITIES),
  entityId: z.string().max(100).optional(),
  summary: z.string().max(500),
  /** Field names changed (never values for sensitive fields). */
  changedFields: z.array(z.string().max(80)).max(50).default([]),
  ipHash: z.string().length(32).optional(),
  createdAt: z.date(),
});
export type AuditLogDoc = z.infer<typeof auditLogDocSchema>;

// ---------- 10. ContactMessage (private) ----------
export const contactMessageDocSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.email().max(254),
  message: z.string().trim().min(1).max(4000),
  status: z.enum(["new", "read", "archived", "spam"]).default("new"),
  /** Single-use confirmation token ID; the unique index blocks replay. */
  confirmJti: z.string().min(16).max(128),
  ipHash: z.string().length(32).optional(),
  createdAt: z.date(),
});
export type ContactMessageDoc = z.infer<typeof contactMessageDocSchema>;

// ---------- 11. UsageCounter (rate limits and budgets, TTL) ----------
export const usageCounterDocSchema = z.object({
  _id: z.string().min(1).max(200),
  count: z.number().int().nonnegative(),
  expireAt: z.date(), // TTL index
});
export type UsageCounterDoc = z.infer<typeof usageCounterDocSchema>;

// ---------- helpers ----------
/** MongoDB projection that includes exactly the given shape's keys and hides _id. */
export function projectionOf(shape: Record<string, unknown>): Record<string, 1 | 0> {
  const projection: Record<string, 1 | 0> = { _id: 0 };
  for (const key of Object.keys(shape)) projection[key] = 1;
  return projection;
}
