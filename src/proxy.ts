import { NextResponse, type NextRequest } from "next/server";
import { decideProxy } from "./lib/auth/proxy-policy.ts";
import { getSessionCookie } from "./lib/auth/request-guards.ts";

/**
 * Next.js 16 Proxy: routing and preliminary request checks ONLY.
 * It is never an authorization boundary. Every protected page, server action
 * and API handler independently calls requireAdmin*().
 *
 * Proxy runs before next.config rewrites, so it sees the private ADMIN_PATH
 * URL and the (blocked) internal /admin-console URL as the client sent them.
 */
function hardenAdmin(response: NextResponse): NextResponse {
  response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  response.headers.set("Cache-Control", "no-store");
  return response;
}

export function proxy(request: NextRequest) {
  const decision = decideProxy({
    pathname: request.nextUrl.pathname,
    method: request.method,
    adminPath: process.env.ADMIN_PATH,
    hasSessionCookie: Boolean(getSessionCookie(request.headers)),
    headers: request.headers,
    host: request.nextUrl.host,
  });

  switch (decision.type) {
    case "notFound":
      // Render the normal 404 page; reveals nothing about the internal route.
      return NextResponse.rewrite(new URL("/404", request.url), { status: 404 });
    case "redirect":
      return hardenAdmin(NextResponse.redirect(new URL(decision.to, request.url)));
    case "json":
      return hardenAdmin(NextResponse.json({ error: decision.error }, { status: decision.status }));
    case "next": {
      const response = NextResponse.next();
      return decision.admin ? hardenAdmin(response) : response;
    }
  }
}

export const config = {
  // Skip static assets and Next internals.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};