import type { NextConfig } from "next";
import { RESUME_FRAME_HEADERS, securityHeaders } from "./src/lib/security-headers";

const isDev = process.env.NODE_ENV !== "production";

// The admin URL is configurable but Next.js cannot create filesystem routes from
// an env var, so a stable internal route (/admin-console) is exposed through a
// rewrite from the private ADMIN_PATH. Read at BUILD time: changing it needs a redeploy.
const adminPath = process.env.ADMIN_PATH;
const adminPathValid = !!adminPath && /^[a-z0-9][a-z0-9-]{7,63}$/.test(adminPath);
if (!adminPathValid && (process.env.VERCEL_ENV === "production" || process.env.VERCEL_ENV === "preview")) {
  throw new Error("ADMIN_PATH must be set (8-64 chars of a-z, 0-9, -) for Vercel builds; the admin area would be unreachable.");
}

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  images: { remotePatterns: [{ protocol: "https", hostname: "res.cloudinary.com", pathname: "/**" }] },
  // The separate 3D universe page was folded into the home page.
  async redirects() {
    return [{ source: "/universe", destination: "/", permanent: false }];
  },
  async headers() {
    // Order matters: for the same header, the later entry wins.
    return [
      { source: "/:path*", headers: securityHeaders(isDev) },
      { source: "/resume", headers: RESUME_FRAME_HEADERS },
      { source: "/resume.pdf", headers: RESUME_FRAME_HEADERS },
    ];
  },
  async rewrites() {
    return {
      beforeFiles: adminPathValid
        ? [{ source: `/${adminPath}/:path*`, destination: "/admin-console/:path*" }]
        : [],
      afterFiles: [],
      fallback: [],
    };
  },
};

export default nextConfig;
