import { z } from "zod";
import { revalidateContent } from "@/lib/cms/revalidate";
import { setImages } from "@/lib/data/admin-media";
import { destroyAsset, fetchResource, getCloudinaryConfig } from "@/lib/media/cloudinary";
import { MEDIA_TARGET_KEYS, MEDIA_TARGETS } from "@/lib/media/targets";
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit/limiter";
import { guard, json } from "../../content/_lib";

export const dynamic = "force-dynamic";
const bodySchema = z.strictObject({
  target: z.enum(MEDIA_TARGET_KEYS as [string, ...string[]]),
  id: z.string().max(40).optional(),
  images: z.array(z.unknown()).max(20),
});
const STATUS = { validation: 422, not_found: 404, invalid_id: 400, not_seeded: 409, lookup_failed: 502 } as const;

/** Replaces the image list for one record: attach, reorder, edit alt/caption, remove. */
export async function PUT(request: Request) {
  const g = await guard(request);
  if (!g.ok) return g.response;
  const limit = await checkRateLimit("uploadSession", g.session.jti);
  if (!limit.ok) return rateLimitResponse(limit);
  const parsed = bodySchema.safeParse(g.body);
  if (!parsed.success) return json({ error: "validation", message: "Invalid request" }, 422);
  const config = getCloudinaryConfig();
  if (!config) return json({ error: "media_not_configured", message: "Cloudinary is not configured." }, 503);

  const target = parsed.data.target as keyof typeof MEDIA_TARGETS;
  const result = await setImages(target, parsed.data.id, parsed.data.images, (id) => fetchResource(id, config));
  if (!result.ok) {
    return json({ error: result.code, message: result.message, ...(result.issues ? { issues: result.issues } : {}) }, STATUS[result.code]);
  }
  // Images we no longer reference are removed from Cloudinary (best effort; each upload is attached only once).
  const deleted = await Promise.all(result.removed.map((id) => destroyAsset(id, config)));
  revalidateContent(target === "projects.screenshots" ? "projects" : target === "ai-lab.media" ? "ai-lab" : target === "profile.avatar" ? "profile" : "settings");
  return json({ ok: true, images: result.images, removed: result.removed.length, cloudDeleted: deleted.filter(Boolean).length });
}
