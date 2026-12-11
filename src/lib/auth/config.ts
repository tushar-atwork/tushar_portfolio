/** Shared auth constants. Pure (no server-only) so Proxy can import it. */

export const SESSION_TTL_SEC = 8 * 60 * 60; // absolute 8h lifetime, no sliding extension
export const CSRF_HEADER = "x-csrf-token";
export const INTERNAL_ADMIN_ROUTE = "/admin-console";
export const LOGIN_API_PATH = "/api/admin/auth/login";
export const LOGIN_PAGE_PATH = "/login";

export function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}

/** `__Host-` requires Secure + Path=/ + no Domain, so it is used in production only. */
export function sessionCookieName(): string {
  return isProduction() ? "__Host-admin_session" : "admin_session";
}