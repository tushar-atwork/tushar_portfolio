import type { NextConfig } from "next";
import { securityHeaders } from "./src/lib/security-headers";

const isDev = process.env.NODE_ENV !== "production";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders(isDev) }];
  },
  // Phase 3 adds the private ADMIN_PATH -> /admin-console rewrite here.
};

export default nextConfig;
