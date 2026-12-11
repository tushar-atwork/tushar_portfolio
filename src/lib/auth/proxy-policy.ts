import { INTERNAL_ADMIN_ROUTE, LOGIN_API_PATH, LOGIN_PAGE_PATH } from "./config.ts";
import { MUTATING_METHODS, isSameOrigin } from "./request-guards.ts";

/**
 * Routing and PRELIMINARY checks for Proxy. This is a cheap first gate only:
 * it checks cookie PRESENCE, never validity. Real authorization is
 * requireAdmin*() in every page, server action and API handler.
 */

export type ProxyInput = {
  pathname: string;
  method: string;
  adminPath: string | undefined; // the private ADMIN_PATH segment, if configured
  hasSessionCookie: boolean;
  headers: { get(name: string): string | null };
  host: string;
};

export type ProxyDecision =
  | { type: "next"; admin: boolean }
  | { type: "notFound" }
  | { type: "redirect"; to: string }
  | { type: "json"; status: 401 | 403; error: string };

const isUnder = (pathname: string, base: string) => pathname === base || pathname.startsWith(`${base}/`);

export function decideProxy(input: ProxyInput): ProxyDecision {
  const { pathname, method, adminPath, hasSessionCookie, headers, host } = input;

  // The internal route must never be reachable directly; only via the private rewrite.
  if (isUnder(pathname, INTERNAL_ADMIN_ROUTE)) return { type: "notFound" };

  // The public login page: reachable without authentication, but never indexed or cached.
  if (pathname === LOGIN_PAGE_PATH || pathname === `${LOGIN_PAGE_PATH}/`) return { type: "next", admin: true };

  // The private admin URL (dashboard and everything below): needs a session.
  if (adminPath && isUnder(pathname, `/${adminPath}`)) {
    if (!hasSessionCookie) return { type: "redirect", to: LOGIN_PAGE_PATH };
    return { type: "next", admin: true };
  }

  if (isUnder(pathname, "/api/admin")) {
    if (MUTATING_METHODS.has(method) && !isSameOrigin(headers, host)) {
      return { type: "json", status: 403, error: "forbidden_origin" };
    }
    if (pathname !== LOGIN_API_PATH && !hasSessionCookie) {
      return { type: "json", status: 401, error: "unauthorized" };
    }
    return { type: "next", admin: true };
  }

  return { type: "next", admin: false };
}