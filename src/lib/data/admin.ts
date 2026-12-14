import "server-only";
import { ObjectId, type Collection, type Document } from "mongodb";
import { ENTITIES, type EntityKey } from "../cms/entities.ts";
import { prepareSettingsUpdate, prepareWrite, WRITE_TARGETS, type Issue } from "../cms/validation.ts";
import { getCollections } from "../db/collections.ts";
import {
  aiExperimentDocSchema, aiNoteDocSchema, experienceDocSchema, profileDocSchema, projectDocSchema,
  skillDocSchema, type Status,
} from "../db/schemas.ts";
import { writeAuditLog } from "./audit.ts";

/**
 * ADMIN DATA ACCESS. May read and write drafts and private fields, so it is
 * importable only from admin pages and /api/admin handlers (ESLint enforces it).
 * Callers MUST have passed requireAdmin*() first: this module does not
 * authenticate by itself. Every mutation writes an audit entry (field NAMES
 * only, never values).
 */

export const ADMIN_MAX_PAGE_SIZE = 50;
export const ADMIN_DEFAULT_PAGE_SIZE = 20;

export type FailCode = "validation" | "not_found" | "conflict" | "invalid_id" | "must_unpublish" | "not_seeded";
export type Failure = { ok: false; code: FailCode; message: string; issues?: Issue[] };
export type Ok<T> = { ok: true } & T;
export type Result<T> = Ok<T> | Failure;

const fail = (code: FailCode, message: string, issues?: Issue[]): Failure => ({
  ok: false, code, message, ...(issues ? { issues } : {}),
});

const DOC_SCHEMAS = {
  projects: projectDocSchema,
  "ai-lab": aiExperimentDocSchema,
  skills: skillDocSchema,
  experience: experienceDocSchema,
  notes: aiNoteDocSchema,
} as const;

async function collectionFor(entity: EntityKey): Promise<Collection<Document>> {
  const all = (await getCollections()) as unknown as Record<string, Collection<Document>>;
  return all[ENTITIES[entity].collection]!;
}

type SingletonCol = Collection<Document & { _id: string }>;

function toObjectId(id: string): ObjectId | null {
  return /^[0-9a-f]{24}$/i.test(id) ? new ObjectId(id) : null;
}

const isDuplicateKey = (error: unknown) => (error as { code?: number } | null)?.code === 11000;
const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const iso = (d: unknown) => (d instanceof Date ? d.toISOString() : null);

// ---------- list / read ----------
export type AdminListQuery = { search?: string; status?: Status; page?: number; pageSize?: number };
export type AdminListItem = {
  id: string;
  title: string;
  secondary: string | null;
  status: Status;
  featured: boolean;
  approvedForPublicChat: boolean | null;
  updatedAt: string | null;
};
export type AdminList = { items: AdminListItem[]; page: number; pageSize: number; total: number; hasMore: boolean };

export function clampAdminPage(page?: number, pageSize?: number) {
  const p = Number.isFinite(page) ? Math.max(1, Math.floor(page as number)) : 1;
  const s = Number.isFinite(pageSize)
    ? Math.min(ADMIN_MAX_PAGE_SIZE, Math.max(1, Math.floor(pageSize as number)))
    : ADMIN_DEFAULT_PAGE_SIZE;
  return { page: p, pageSize: s };
}

export async function listContent(entity: EntityKey, query: AdminListQuery = {}): Promise<AdminList> {
  const config = ENTITIES[entity];
  const col = await collectionFor(entity);
  const { page, pageSize } = clampAdminPage(query.page, query.pageSize);

  const filter: Document = {};
  if (query.status === "draft" || query.status === "published") filter.status = query.status;
  const term = (query.search ?? "").trim().slice(0, 100);
  if (term) {
    const rx = new RegExp(escapeRegex(term), "i");
    filter.$or = [config.titleField, ...(config.secondaryField ? [config.secondaryField] : [])].map((f) => ({ [f]: rx }));
  }

  const [docs, total] = await Promise.all([
    col.find(filter).sort({ updatedAt: -1, _id: -1 }).skip((page - 1) * pageSize).limit(pageSize).toArray(),
    col.countDocuments(filter),
  ]);
  return {
    items: docs.map((d) => ({
      id: String(d._id),
      title: String(d[config.titleField] ?? ""),
      secondary: config.secondaryField && d[config.secondaryField] != null ? String(d[config.secondaryField]) : null,
      status: d.status === "published" ? "published" : "draft",
      featured: d.featured === true,
      approvedForPublicChat: entity === "notes" ? d.approvedForPublicChat === true : null,
      updatedAt: iso(d.updatedAt),
    })),
    page,
    pageSize,
    total,
    hasMore: page * pageSize < total,
  };
}

export type AdminDoc = {
  id: string;
  status: Status;
  publishedAt: string | null;
  updatedAt: string | null;
  /** Editable field values only (JSON-safe). Image fields are not included. */
  values: Record<string, unknown>;
};

function toAdminDoc(entity: EntityKey | "profile", doc: Document, id: string): AdminDoc {
  const values: Record<string, unknown> = {};
  for (const key of WRITE_TARGETS[entity].keys) if (key in doc) values[key] = doc[key];
  return {
    id,
    status: doc.status === "published" ? "published" : "draft",
    publishedAt: iso(doc.publishedAt),
    updatedAt: iso(doc.updatedAt),
    values,
  };
}

export async function getContent(entity: EntityKey, id: string): Promise<AdminDoc | null> {
  const oid = toObjectId(id);
  if (!oid) return null;
  const doc = await (await collectionFor(entity)).findOne({ _id: oid });
  return doc ? toAdminDoc(entity, doc, id) : null;
}

// ---------- create / update ----------
export async function createContent(entity: EntityKey, body: unknown): Promise<Result<{ id: string; slug?: string }>> {
  const prepared = prepareWrite(entity, null, body);
  if (!prepared.ok) return fail("validation", "Validation failed", prepared.issues);
  const now = new Date();
  const doc = DOC_SCHEMAS[entity].parse({
    ...prepared.data, status: "draft", publishedAt: null, createdAt: now, updatedAt: now,
  });
  try {
    const { insertedId } = await (await collectionFor(entity)).insertOne(doc as Document);
    const id = String(insertedId);
    await writeAuditLog({
      action: "create", entityType: ENTITIES[entity].auditType, entityId: id,
      summary: `Created ${ENTITIES[entity].singular} (draft)`, changedFields: prepared.changedFields,
    });
    return { ok: true, id, ...(typeof prepared.data.slug === "string" ? { slug: prepared.data.slug } : {}) };
  } catch (error) {
    if (isDuplicateKey(error)) return fail("conflict", "That slug is already in use", [{ path: "slug", message: "Already in use" }]);
    throw error;
  }
}

export async function updateContent(entity: EntityKey, id: string, body: unknown): Promise<Result<{ slug?: string }>> {
  const oid = toObjectId(id);
  if (!oid) return fail("invalid_id", "Invalid id");
  const col = await collectionFor(entity);
  const existing = await col.findOne({ _id: oid });
  if (!existing) return fail("not_found", "Not found");

  const prepared = prepareWrite(entity, existing, body);
  if (!prepared.ok) return fail("validation", "Validation failed", prepared.issues);
  if (prepared.changedFields.length === 0) return { ok: true, ...slugOf(existing) };

  try {
    await col.updateOne(
      { _id: oid },
      {
        $set: { ...prepared.set, updatedAt: new Date() },
        ...(prepared.unset.length ? { $unset: Object.fromEntries(prepared.unset.map((k) => [k, ""])) } : {}),
      },
    );
  } catch (error) {
    if (isDuplicateKey(error)) return fail("conflict", "That slug is already in use", [{ path: "slug", message: "Already in use" }]);
    throw error;
  }
  await writeAuditLog({
    action: "update", entityType: ENTITIES[entity].auditType, entityId: id,
    summary: `Updated ${ENTITIES[entity].singular} (${existing.status})`, changedFields: prepared.changedFields,
  });
  const slug = typeof prepared.data.slug === "string" ? prepared.data.slug : undefined;
  return { ok: true, ...(slug ? { slug } : {}) };
}

function slugOf(doc: Document): { slug?: string } {
  return typeof doc.slug === "string" ? { slug: doc.slug } : {};
}

// ---------- publish / unpublish / delete ----------
export async function setContentStatus(entity: EntityKey, id: string, status: Status): Promise<Result<{ slug?: string }>> {
  const oid = toObjectId(id);
  if (!oid) return fail("invalid_id", "Invalid id");
  const col = await collectionFor(entity);
  const existing = await col.findOne({ _id: oid });
  if (!existing) return fail("not_found", "Not found");

  if (status === "published") {
    // A record must be complete and valid before it can go public.
    const check = DOC_SCHEMAS[entity].safeParse(existing);
    if (!check.success) {
      return fail("validation", "Cannot publish: the record is incomplete or invalid", check.error.issues.map((i) => ({
        path: i.path.join("."), message: i.message,
      })));
    }
  }
  const now = new Date();
  await col.updateOne(
    { _id: oid },
    {
      $set: status === "published"
        ? { status, publishedAt: (existing.publishedAt as Date | null) ?? now, updatedAt: now }
        : { status, publishedAt: null, updatedAt: now },
    },
  );
  await writeAuditLog({
    action: status === "published" ? "publish" : "unpublish",
    entityType: ENTITIES[entity].auditType, entityId: id,
    summary: `${status === "published" ? "Published" : "Unpublished"} ${ENTITIES[entity].singular}`,
    changedFields: ["status"],
  });
  return { ok: true, ...slugOf(existing) };
}

/** Only unpublished drafts can be deleted; published content must be unpublished first. */
export async function deleteContent(entity: EntityKey, id: string): Promise<Result<{ slug?: string }>> {
  const oid = toObjectId(id);
  if (!oid) return fail("invalid_id", "Invalid id");
  const col = await collectionFor(entity);
  const existing = await col.findOne({ _id: oid });
  if (!existing) return fail("not_found", "Not found");
  if (existing.status === "published") return fail("must_unpublish", "Unpublish this record before deleting it");
  const { deletedCount } = await col.deleteOne({ _id: oid, status: { $ne: "published" } });
  if (deletedCount === 0) return fail("must_unpublish", "Unpublish this record before deleting it");
  await writeAuditLog({
    action: "delete", entityType: ENTITIES[entity].auditType, entityId: id,
    summary: `Deleted ${ENTITIES[entity].singular} draft`,
  });
  return { ok: true, ...slugOf(existing) };
}

// ---------- profile (singleton) ----------
export async function getProfile(): Promise<AdminDoc | null> {
  const doc = await (await getCollections()).profile.findOne({ _id: "profile" });
  return doc ? toAdminDoc("profile", doc, "profile") : null;
}

export async function saveProfile(body: unknown): Promise<Result<{ created: boolean }>> {
  const col = (await getCollections()).profile as unknown as SingletonCol;
  const existing = await col.findOne({ _id: "profile" });
  const prepared = prepareWrite("profile", existing, body);
  if (!prepared.ok) return fail("validation", "Validation failed", prepared.issues);
  const now = new Date();
  if (!existing) {
    const doc = profileDocSchema.parse({ ...prepared.data, status: "draft", publishedAt: null, createdAt: now, updatedAt: now });
    await col.updateOne({ _id: "profile" }, { $setOnInsert: doc as Document }, { upsert: true });
  } else if (prepared.changedFields.length > 0) {
    await col.updateOne(
      { _id: "profile" },
      {
        $set: { ...prepared.set, updatedAt: now },
        ...(prepared.unset.length ? { $unset: Object.fromEntries(prepared.unset.map((k) => [k, ""])) } : {}),
      },
    );
  }
  if (!existing || prepared.changedFields.length > 0) {
    await writeAuditLog({
      action: existing ? "update" : "create", entityType: "profile", entityId: "profile",
      summary: `${existing ? "Updated" : "Created"} profile`, changedFields: prepared.changedFields,
    });
  }
  return { ok: true, created: !existing };
}

export async function setProfileStatus(status: Status): Promise<Result<unknown>> {
  const col = (await getCollections()).profile as unknown as SingletonCol;
  const existing = await col.findOne({ _id: "profile" });
  if (!existing) return fail("not_found", "Create the profile first");
  if (status === "published") {
    const check = profileDocSchema.safeParse(existing);
    if (!check.success) {
      return fail("validation", "Cannot publish: the profile is incomplete or invalid", check.error.issues.map((i) => ({
        path: i.path.join("."), message: i.message,
      })));
    }
  }
  const now = new Date();
  await col.updateOne(
    { _id: "profile" },
    { $set: status === "published" ? { status, publishedAt: (existing.publishedAt as Date | null) ?? now, updatedAt: now } : { status, publishedAt: null, updatedAt: now } },
  );
  await writeAuditLog({
    action: status === "published" ? "publish" : "unpublish", entityType: "profile", entityId: "profile",
    summary: `${status === "published" ? "Published" : "Unpublished"} profile`, changedFields: ["status"],
  });
  return { ok: true };
}

// ---------- settings (singleton) ----------
export type AdminSettings = {
  defaultTheme: string;
  scene: Record<string, unknown>;
  seo: Record<string, unknown>;
  chat: Record<string, unknown>;
  story: Record<string, unknown>;
  live: Record<string, unknown>;
  audio: Record<string, unknown>;
  assistant: Record<string, unknown>;
  display: Record<string, unknown>;
  updatedAt: string | null;
};

export async function getSettings(): Promise<AdminSettings | null> {
  const doc = await (await getCollections()).settings.findOne({ _id: "settings" });
  if (!doc) return null;
  return {
    defaultTheme: doc.defaultTheme,
    scene: doc.scene as unknown as Record<string, unknown>,
    seo: doc.seo as unknown as Record<string, unknown>,
    chat: doc.chat as unknown as Record<string, unknown>,
    story: (doc.story ?? {}) as Record<string, unknown>,
    live: (doc.live ?? {}) as Record<string, unknown>,
    audio: (doc.audio ?? {}) as Record<string, unknown>,
    assistant: (doc.assistant ?? {}) as Record<string, unknown>,
    display: (doc.display ?? {}) as Record<string, unknown>,
    updatedAt: iso(doc.updatedAt),
  };
}

export async function saveSettings(body: unknown): Promise<Result<unknown>> {
  const col = (await getCollections()).settings as unknown as SingletonCol;
  const existing = await col.findOne({ _id: "settings" });
  if (!existing) return fail("not_seeded", "Settings are not initialised. Run `npm run db:setup -- --seed`.");
  const prepared = prepareSettingsUpdate(existing, body);
  if (!prepared.ok) return fail("validation", "Validation failed", prepared.issues);
  await col.updateOne({ _id: "settings" }, { $set: { ...prepared.set, updatedAt: new Date() } });
  await writeAuditLog({
    action: "settings_change", entityType: "settings", entityId: "settings",
    summary: "Updated settings", changedFields: prepared.changedFields,
  });
  return { ok: true };
}

// ---------- dashboard / audit ----------
export type ContentCounts = Record<EntityKey | "profile", { draft: number; published: number }>;

export async function getContentCounts(): Promise<ContentCounts> {
  const counts = {} as ContentCounts;
  for (const key of Object.keys(ENTITIES) as EntityKey[]) {
    const col = await collectionFor(key);
    const [draft, published] = await Promise.all([
      col.countDocuments({ status: { $ne: "published" } }),
      col.countDocuments({ status: "published" }),
    ]);
    counts[key] = { draft, published };
  }
  const profile = await getProfile();
  counts.profile = { draft: profile?.status === "draft" ? 1 : 0, published: profile?.status === "published" ? 1 : 0 };
  return counts;
}

export type AuditEntry = {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  summary: string;
  changedFields: string[];
  createdAt: string | null;
};

export async function listAuditLogs(page = 1, pageSize = 50): Promise<{ items: AuditEntry[]; page: number; hasMore: boolean }> {
  const { page: p, pageSize: s } = clampAdminPage(page, pageSize);
  const docs = await (await getCollections()).auditLogs
    .find({}).sort({ createdAt: -1, _id: -1 }).skip((p - 1) * s).limit(s + 1).toArray();
  return {
    page: p,
    hasMore: docs.length > s,
    items: docs.slice(0, s).map((d) => ({
      id: String(d._id),
      action: d.action,
      entityType: d.entityType,
      entityId: d.entityId ?? null,
      summary: d.summary,
      changedFields: d.changedFields ?? [],
      createdAt: iso(d.createdAt),
    })),
  };
}
