import { cloudinaryImageUrl } from "../media/url.ts";

/** 1200x630 social share image URL, or null. Falls back to the site-wide image. */
export function ogImageUrl(cloudName: string | null, ...publicIds: Array<string | undefined>): string | null {
  if (!cloudName) return null;
  for (const id of publicIds) {
    if (!id) continue;
    const url = cloudinaryImageUrl(cloudName, id, { width: 1200, height: 630 });
    if (url) return url;
  }
  return null;
}
