import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  // The private admin URL is intentionally NOT listed here (listing would reveal it).
  // Admin pages are protected by auth and send noindex headers.
  const base = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/"] },
    sitemap: `${base}/sitemap.xml`,
  };
}

