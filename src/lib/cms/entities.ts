/**
 * CMS entity definitions: pure data, no server imports, no zod. Client forms
 * render from these specs; the server validates with src/lib/cms/validation.ts
 * (the specs never replace validation, they only describe the form).
 *
 * Images (avatar, screenshots, media, OG images) are Phase 5 (Cloudinary). The
 * editors never send those fields and updates never touch them.
 */

export type FieldKind =
  | "text" | "textarea" | "url" | "number" | "boolean" | "list" | "month" | "slug" | "seo" | "links";

export type FieldSpec = {
  key: string;
  label: string;
  kind: FieldKind;
  /** Optional fields may be left empty; empty clears the stored value. */
  optional?: boolean;
  help?: string;
  rows?: number;
  max?: number;
};

export const ENTITY_KEYS = ["projects", "ai-lab", "skills", "experience", "notes"] as const;
export type EntityKey = (typeof ENTITY_KEYS)[number];

export type EntityConfig = {
  key: EntityKey;
  /** MongoDB collection name (see db/collections.ts). */
  collection: "projects" | "aiExperiments" | "skills" | "experience" | "aiNotes";
  /** Audit entity type (see db/schemas.ts AUDIT_ENTITIES). */
  auditType: "project" | "aiExperiment" | "skill" | "experience" | "aiNote";
  singular: string;
  plural: string;
  titleField: string;
  secondaryField?: string;
  hasSlug: boolean;
  fields: FieldSpec[];
};

const adminNotes: FieldSpec = {
  key: "adminNotes", label: "Private admin notes", kind: "textarea", rows: 3, optional: true,
  help: "Never shown publicly or to the chatbot.",
};

export const ENTITIES: Record<EntityKey, EntityConfig> = {
  projects: {
    key: "projects", collection: "projects", auditType: "project",
    singular: "project", plural: "Projects", titleField: "title", secondaryField: "slug", hasSlug: true,
    fields: [
      { key: "title", label: "Title", kind: "text" },
      { key: "slug", label: "Slug", kind: "slug", help: "Lowercase letters, digits and hyphens. Used in the public URL." },
      { key: "summary", label: "Summary", kind: "textarea", rows: 3, max: 500 },
      { key: "problem", label: "Problem", kind: "textarea", rows: 5, optional: true },
      { key: "solution", label: "Solution", kind: "textarea", rows: 5, optional: true },
      { key: "myContribution", label: "My contribution", kind: "textarea", rows: 5, optional: true },
      { key: "technologies", label: "Technologies", kind: "list", optional: true },
      { key: "features", label: "Features", kind: "list", optional: true },
      { key: "architectureOverview", label: "Architecture overview", kind: "textarea", rows: 5, optional: true },
      { key: "liveUrl", label: "Live URL", kind: "url", optional: true },
      { key: "githubUrl", label: "GitHub URL", kind: "url", optional: true },
      { key: "featured", label: "Featured", kind: "boolean" },
      { key: "order", label: "Order", kind: "number", help: "Lower numbers appear first." },
      { key: "seo", label: "SEO", kind: "seo", optional: true },
      adminNotes,
    ],
  },
  "ai-lab": {
    key: "ai-lab", collection: "aiExperiments", auditType: "aiExperiment",
    singular: "AI experiment", plural: "AI Lab", titleField: "title", secondaryField: "slug", hasSlug: true,
    fields: [
      { key: "title", label: "Title", kind: "text" },
      { key: "slug", label: "Slug", kind: "slug", help: "Lowercase letters, digits and hyphens." },
      { key: "summary", label: "Summary", kind: "textarea", rows: 3, max: 500 },
      { key: "description", label: "Description", kind: "textarea", rows: 8, optional: true },
      { key: "technologies", label: "Technologies", kind: "list", optional: true },
      { key: "demoUrl", label: "Demo URL", kind: "url", optional: true },
      { key: "repoUrl", label: "Repository URL", kind: "url", optional: true },
      { key: "featured", label: "Featured", kind: "boolean" },
      { key: "order", label: "Order", kind: "number" },
      { key: "seo", label: "SEO", kind: "seo", optional: true },
      adminNotes,
    ],
  },
  skills: {
    key: "skills", collection: "skills", auditType: "skill",
    singular: "skill", plural: "Skills", titleField: "name", secondaryField: "category", hasSlug: false,
    fields: [
      { key: "name", label: "Name", kind: "text" },
      { key: "category", label: "Category", kind: "text" },
      { key: "level", label: "Level (1 to 5)", kind: "number", optional: true },
      { key: "order", label: "Order", kind: "number" },
      adminNotes,
    ],
  },
  experience: {
    key: "experience", collection: "experience", auditType: "experience",
    singular: "experience entry", plural: "Experience", titleField: "role", secondaryField: "organization", hasSlug: false,
    fields: [
      { key: "role", label: "Role", kind: "text" },
      { key: "organization", label: "Organization", kind: "text" },
      { key: "location", label: "Location", kind: "text", optional: true },
      { key: "startDate", label: "Start (YYYY-MM)", kind: "month" },
      { key: "endDate", label: "End (YYYY-MM)", kind: "month", optional: true },
      { key: "current", label: "Current role", kind: "boolean" },
      { key: "summary", label: "Summary", kind: "textarea", rows: 4, max: 1000 },
      { key: "highlights", label: "Highlights", kind: "list", optional: true },
      { key: "order", label: "Order", kind: "number" },
      adminNotes,
    ],
  },
  notes: {
    key: "notes", collection: "aiNotes", auditType: "aiNote",
    singular: "AI note", plural: "AI notes", titleField: "title", hasSlug: false,
    fields: [
      { key: "title", label: "Title", kind: "text" },
      { key: "content", label: "Content", kind: "textarea", rows: 8, max: 4000 },
      { key: "tags", label: "Tags", kind: "list", optional: true },
      {
        key: "approvedForPublicChat", label: "Approved for public chatbot", kind: "boolean",
        help: "The chatbot may use a note only when it is BOTH published and approved here.",
      },
      adminNotes,
    ],
  },
};

export function isEntityKey(value: string): value is EntityKey {
  return (ENTITY_KEYS as readonly string[]).includes(value);
}

export const PROFILE_FIELDS: FieldSpec[] = [
  { key: "name", label: "Name", kind: "text" },
  { key: "headline", label: "Headline", kind: "text" },
  { key: "identity", label: "Professional identity", kind: "text" },
  { key: "bio", label: "Bio", kind: "textarea", rows: 8, optional: true },
  { key: "location", label: "Location", kind: "text", optional: true },
  { key: "socialLinks", label: "Social links", kind: "links", optional: true },
  adminNotes,
];
