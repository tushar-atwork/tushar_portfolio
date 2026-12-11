import { MEDIA_ROOT } from "./targets.ts";

/**
 * Delivery URLs. The public ID is validated so a stored value can never inject
 * path segments, transformations or query strings into the URL.
 */
const SAFE_ID = new RegExp(`^${MEDIA_ROOT}/[a-z0-9-]+/[A-Za-z0-9_-]{6,100}$`);
const SAFE_CLOUD = /^[a-z0-9_-]{2,64}$/i;

export function cloudinaryImageUrl(
  cloudName: string,
  publicId: string,
  opts: { width: number; height?: number } = { width: 800 },
): string | null {
  if (!SAFE_CLOUD.test(cloudName) || !SAFE_ID.test(publicId)) return null;
  const width = Math.min(4000, Math.max(16, Math.round(opts.width)));
  const height = opts.height ? `,h_${Math.min(4000, Math.max(16, Math.round(opts.height)))},c_fill` : ",c_limit";
  return `https://res.cloudinary.com/${cloudName}/image/upload/f_auto,q_auto,w_${width}${height}/${publicId}`;
}
