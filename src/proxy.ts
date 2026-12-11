import { NextResponse } from "next/server";

/**
 * Next.js 16 Proxy (replaces middleware.ts). Routing and preliminary request
 * checks ONLY. It is never an authorization boundary: every protected page,
 * server action and API handler must call requireAdmin() itself (Phase 3).
 *
 * Phase 1: pass-through skeleton. Phase 3 adds the admin-path handling,
 * session-cookie presence check and Origin check for mutating requests.
 */
export function proxy() {
  return NextResponse.next();
}

export const config = {
  // Skip static assets and Next internals.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};

