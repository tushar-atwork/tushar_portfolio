import { z } from "zod";
import { revalidateContent } from "@/lib/cms/revalidate";
import { setAudio } from "@/lib/data/admin-audio";
import { AUDIO_FOLDER, createAudioTicket, destroyAudio, fetchAudioResource, getCloudinaryConfig } from "@/lib/media/cloudinary";
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit/limiter";
import { AUDIO_FORMATS, AUDIO_SLOTS, maxAudioBytes, type StoredAudio } from "@/lib/sound/catalog";
import { guard, json } from "../../content/_lib";

export const dynamic = "force-dynamic";

const saveSchema = z.strictObject({
  slot: z.enum(AUDIO_SLOTS),
  /** null goes back to the built-in sound. */
  publicId: z.string().regex(new RegExp(`^${AUDIO_FOLDER}/[A-Za-z0-9_-]{6,100}$`)).nullable(),
});

const notConfigured = () => json({ error: "media_not_configured", message: "Cloudinary is not configured." }, 503);

/** Signed ticket for ONE direct browser upload of a sound file. Admin session + CSRF + Origin. */
export async function POST(request: Request) {
  const g = await guard(request);
  if (!g.ok) return g.response;
  const limit = await checkRateLimit("uploadSession", g.session.jti);
  if (!limit.ok) return rateLimitResponse(limit);
  const config = getCloudinaryConfig();
  if (!config) return notConfigured();
  return json({ ok: true, ...createAudioTicket(config) });
}

/** Attaches an uploaded file to a sound, after checking it on Cloudinary, or removes it. */
export async function PUT(request: Request) {
  const g = await guard(request);
  if (!g.ok) return g.response;
  const limit = await checkRateLimit("uploadSession", g.session.jti);
  if (!limit.ok) return rateLimitResponse(limit);
  const parsed = saveSchema.safeParse(g.body);
  if (!parsed.success) return json({ error: "validation", message: "Invalid request" }, 422);
  const config = getCloudinaryConfig();
  if (!config) return notConfigured();
  const { slot, publicId } = parsed.data;

  let audio: StoredAudio | null = null;
  if (publicId) {
    let resource;
    try {
      resource = await fetchAudioResource(publicId, config);
    } catch {
      return json({ error: "lookup_failed", message: "Could not check the upload. Please try again." }, 502);
    }
    const format = AUDIO_FORMATS.find((f) => f === resource?.format);
    if (!resource) return json({ error: "not_found", message: "Upload not found" }, 404);
    if (!format || resource.bytes > maxAudioBytes(slot)) {
      await destroyAudio(publicId, config);
      return json({ error: "validation", message: `Use an mp3, ogg or wav file up to ${Math.round(maxAudioBytes(slot) / 1024)} KB.` }, 422);
    }
    audio = { publicId, format };
  }

  const saved = await setAudio(slot, audio);
  if (!saved) return json({ error: "not_seeded", message: "Settings are not initialised." }, 409);
  if (saved.replaced && saved.replaced !== publicId) await destroyAudio(saved.replaced, config);
  revalidateContent("settings");
  return json({ ok: true, audio });
}
