import type { MetadataRoute } from "next";

// Published content only; later phases add project and AI Lab URLs.
export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  return [{ url: base, changeFrequency: "monthly", priority: 1 }];
}
