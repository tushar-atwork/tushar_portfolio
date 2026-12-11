import { z } from "zod";
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit/limiter";
import { createUploadTicket, getCloudinaryConfig } from "@/lib/media/cloudinary";
import { MEDIA_TARGET_KEYS } from "@/lib/media/targets";
import { guard, json } from "../../content/_lib";

export const dynamic = "force-dynamic";
const bodySchema = z.strictObject({ target: z.enum(MEDIA_TARGET_KEYS as [string, ...string[]]) });

/**
 * Issues a short-lived signed ticket for ONE direct browser upload to Cloudinary
 * (uploads bypass our 4.5 MB function limit). Admin session + CSRF + Origin,
 * then a per-session rate limit that fails closed.
 */
export async function POST(request: Request) {
  const g = await guard(request);
  if (!g.ok) return g.response;
  const limit = await checkRateLimit("uploadSession", g.session.jti);
  if (!limit.ok) return rateLimitResponse(limit);
  const parsed = bodySchema.safeParse(g.body);
  if (!parsed.success) return json({ error: "validation", message: "Unknown media target" }, 422);
  const config = getCloudinaryConfig();
  if (!config) return json({ error: "media_not_configured", message: "Cloudinary is not configured." }, 503);
  const ticket = createUploadTicket(parsed.data.target as never, config);
  return json({ ok: true, ...ticket, cloudName: config.cloudName });
}
