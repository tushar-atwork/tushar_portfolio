import { timingSafeEqual } from "node:crypto";
import { getClientIp } from "@/lib/client-ip";

/**
 * Deployment-verification endpoint for client IP detection. It exists only so
 * the real behaviour of Vercel's headers can be checked on a preview/production
 * deployment (see scripts/verify-client-ip.mjs). It is disabled (404) unless
 * DIAG_TOKEN is set; unset the variable after verification.
 */
export const dynamic = "force-dynamic";

function tokenMatches(provided: string | null, expected: string): boolean {
  if (!provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function GET(request: Request) {
  const expected = process.env.DIAG_TOKEN;
  if (!expected || expected.length < 24) return new Response(null, { status: 404 });
  if (!tokenMatches(request.headers.get("x-diag-token"), expected)) {
    return new Response(null, { status: 404 });
  }
  const h = request.headers;
  return Response.json(
    {
      onVercel: process.env.VERCEL === "1",
      derivedIp: getClientIp(h),
      headers: {
        "x-vercel-forwarded-for": h.get("x-vercel-forwarded-for"),
        "x-real-ip": h.get("x-real-ip"),
        "x-forwarded-for": h.get("x-forwarded-for"),
      },
    },
    { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } },
  );
}
