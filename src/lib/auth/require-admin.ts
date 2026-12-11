import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { captureException } from "../monitoring.ts";
import { LOGIN_PAGE_PATH, sessionCookieName } from "./config.ts";
import { csrfMatches, getSessionCookie, isSameOrigin, MUTATING_METHODS } from "./request-guards.ts";
import { verifySession, type AdminSession } from "./session.ts";

/**
 * INDEPENDENT authorization checks. Every protected page, server action and
 * API handler calls one of these itself; Proxy is only a first gate. All of
 * them fail closed: a session store error is treated as "not authenticated".
 */

async function safeVerify(token: string | undefined): Promise<AdminSession | null> {
  try {
    return await verifySession(token);
  } catch (error) {
    captureException(error, { area: "require-admin" });
    return null;
  }
}

/** Session for the current request (pages, layouts, server actions), or null. */
export async function getAdminSession(): Promise<AdminSession | null> {
  const jar = await cookies();
  return safeVerify(jar.get(sessionCookieName())?.value);
}

/** Protected pages and layouts: redirects to the login page when unauthenticated. */
export async function requireAdminPage(): Promise<AdminSession> {
  const session = await getAdminSession();
  if (!session) redirect(LOGIN_PAGE_PATH);
  return session;
}

/** Server actions: throws (never returns) when unauthenticated. */
export async function requireAdminAction(): Promise<AdminSession> {
  const session = await getAdminSession();
  if (!session) throw new Error("Unauthorized");
  return session;
}

export type ApiGuard = { ok: true; session: AdminSession } | { ok: false; response: Response };

const deny = (status: 401 | 403, error: string): ApiGuard => ({
  ok: false,
  response: Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } }),
});

/**
 * API route handlers. For state-changing methods this also enforces Origin
 * validation and the per-session CSRF token.
 */
export async function requireAdminApi(request: Request): Promise<ApiGuard> {
  const session = await safeVerify(getSessionCookie(request.headers));
  if (!session) return deny(401, "unauthorized");
  if (MUTATING_METHODS.has(request.method)) {
    if (!isSameOrigin(request.headers, new URL(request.url).host)) return deny(403, "forbidden_origin");
    if (!csrfMatches(request.headers, session.csrfToken)) return deny(403, "invalid_csrf");
  }
  return { ok: true, session };
}