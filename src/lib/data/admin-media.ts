import "server-only";
import { ObjectId, type Collection, type Document } from "mongodb";
import { z } from "zod";
import { MAX_BYTES, MAX_PIXELS, ALLOWED_FORMATS, MEDIA_TARGETS, publicIdPattern, type ImageItem, type MediaTarget } from "../media/targets.ts";
import type { CloudinaryResource } from "../media/cloudinary.ts";
import { getCollections } from "../db/collections.ts";
import { writeAuditLog } from "./audit.ts";
import type { Issue } from "../cms/validation.ts";

/**
 * Attach, reorder, edit and remove images for a record. Admin only (callers
 * must have passed requireAdminApi). Newly referenced images are looked up on
 * Cloudinary; width, height, format and size come from Cloudinary, never from
 * the browser, and only assets in our own folder for that target are accepted.
 */

export type MediaFailCode = "validation" | "not_found" | "invalid_id" | "not_seeded" | "lookup_failed";
export type MediaResult =
  | { ok: true; removed: string[]; images: ImageItem[] }
  | { ok: false; code: MediaFailCode; message: string; issues?: Issue[] };
export type ResourceLookup = (publicId: string) => Promise<CloudinaryResource | null>;

const fail = (code: MediaFailCode, message: string, issues?: Issue[]): MediaResult => ({ ok: false, code, message, ...(issues ? { issues } : {}) });

async function locate(target: MediaTarget, id: string | undefined): Promise<{ doc: Document; col: Collection<Document>; filter: Document } | "invalid_id" | null> {
  const c = (await getCollections()) as unknown as Record<string, Collection<Document>>;
  if (target === "projects.screenshots" || target === "ai-lab.media") {
    if (!id || !/^[0-9a-f]{24}$/i.test(id)) return "invalid_id";
    const col = c[target === "projects.screenshots" ? "projects" : "aiExperiments"]!;
    const filter = { _id: new ObjectId(id) };
    const doc = await col.findOne(filter);
    return doc ? { doc, col, filter } : null;
  }
  const col = c[target === "profile.avatar" ? "profile" : "settings"]!;
  const filter = { _id: target === "profile.avatar" ? "profile" : "settings" } as unknown as Document;
  const doc = await col.findOne(filter);
  return doc ? { doc, col, filter } : null;
}

function currentImages(target: MediaTarget, doc: Document): ImageItem[] {
  switch (target) {
    case "projects.screenshots": return (doc.screenshots ?? []) as ImageItem[];
    case "ai-lab.media": return (doc.media ?? []) as ImageItem[];
    case "profile.avatar": return doc.avatar ? [doc.avatar as ImageItem] : [];
    case "settings.og": return doc.seo?.ogImagePublicId ? [{ publicId: doc.seo.ogImagePublicId as string, alt: "" }] : [];
  }
}

export async function getImages(target: MediaTarget, id?: string): Promise<ImageItem[] | null> {
  const found = await locate(target, id);
  return found && found !== "invalid_id" ? currentImages(target, found.doc) : null;
}

function inputSchema(target: MediaTarget) {
  const cfg = MEDIA_TARGETS[target];
  const pattern = publicIdPattern(target);
  return z.array(
    z.strictObject({
      publicId: z.string().regex(pattern, "Not an image from this site's media library"),
      alt: cfg.altRequired ? z.string().trim().min(1, "Alt text is required: describe the image").max(300) : z.string().trim().max(300).default(""),
      caption: z.string().trim().max(300).optional().transform((v) => v || undefined),
    }),
  ).max(cfg.max, `At most ${cfg.max} image(s)`);
}

export async function setImages(target: MediaTarget, id: string | undefined, input: unknown, lookup: ResourceLookup): Promise<MediaResult> {
  const parsed = inputSchema(target).safeParse(input);
  if (!parsed.success) {
    return fail("validation", "Validation failed", parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })));
  }
  const wanted = parsed.data;
  if (new Set(wanted.map((w) => w.publicId)).size !== wanted.length) {
    return fail("validation", "Validation failed", [{ path: "", message: "Duplicate image" }]);
  }

  const found = await locate(target, id);
  if (found === "invalid_id") return fail("invalid_id", "Invalid id");
  if (!found) return fail(target === "settings.og" ? "not_seeded" : "not_found", "Not found");
  const existing = currentImages(target, found.doc);
  const known = new Map(existing.map((e) => [e.publicId, e]));

  const items: ImageItem[] = [];
  for (const w of wanted) {
    const prior = known.get(w.publicId);
    if (prior) {
      items.push({ publicId: w.publicId, alt: w.alt, ...(w.caption ? { caption: w.caption } : {}), ...(prior.width ? { width: prior.width } : {}), ...(prior.height ? { height: prior.height } : {}) });
      continue;
    }
    let meta: CloudinaryResource | null;
    try {
      meta = await lookup(w.publicId);
    } catch {
      return fail("lookup_failed", "Could not verify the upload with Cloudinary. Please try again.");
    }
    if (!meta) return fail("validation", "Validation failed", [{ path: w.publicId, message: "Upload not found" }]);
    if (!(ALLOWED_FORMATS as readonly string[]).includes(meta.format)) return fail("validation", "Validation failed", [{ path: w.publicId, message: `Format .${meta.format} is not allowed` }]);
    if (meta.bytes > MAX_BYTES) return fail("validation", "Validation failed", [{ path: w.publicId, message: "Image is larger than 10 MB" }]);
    if (meta.width * meta.height > MAX_PIXELS) return fail("validation", "Validation failed", [{ path: w.publicId, message: "Image has too many pixels" }]);
    items.push({ publicId: w.publicId, alt: w.alt, ...(w.caption ? { caption: w.caption } : {}), width: meta.width, height: meta.height });
  }

  const now = new Date();
  const { col, filter } = found;
  if (target === "projects.screenshots") await col.updateOne(filter, { $set: { screenshots: items, updatedAt: now } });
  else if (target === "ai-lab.media") await col.updateOne(filter, { $set: { media: items, updatedAt: now } });
  else if (target === "profile.avatar") {
    await col.updateOne(filter, items[0] ? { $set: { avatar: items[0], updatedAt: now } } : { $unset: { avatar: "" }, $set: { updatedAt: now } });
  } else {
    await col.updateOne(filter, items[0] ? { $set: { "seo.ogImagePublicId": items[0].publicId, updatedAt: now } } : { $unset: { "seo.ogImagePublicId": "" }, $set: { updatedAt: now } });
  }

  const entityType = target === "projects.screenshots" ? "project" : target === "ai-lab.media" ? "aiExperiment" : target === "profile.avatar" ? "profile" : "settings";
  await writeAuditLog({
    action: target === "settings.og" ? "settings_change" : "update",
    entityType,
    ...(id ? { entityId: id } : {}),
    summary: `Updated images (${target}): ${items.length} now attached`,
    changedFields: [target],
  });
  const kept = new Set(items.map((i) => i.publicId));
  return { ok: true, images: items, removed: existing.map((e) => e.publicId).filter((p) => !kept.has(p)) };
}
