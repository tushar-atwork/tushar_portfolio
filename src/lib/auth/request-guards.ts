import { timingSafeEqual } from "node:crypto";
import { CSRF_HEADER, SESSION_TTL_SEC, isProduction, sessionCookieName } from "./config.ts";

/** Pure request helpers shared by Proxy and route handlers (no server-only, no DB). */

export const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function parseCookies(header: string | null | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index < 1) continue;
    const name = part.slice(0, index).trim();
    if (!name) continue;
    if (!(name in out)) out[name] = part.slice(index + 1).trim();
  }
  return out;
}

export function getSessionCookie(headers: { get(name: string): string | null }): string | undefined {
  return parseCookies(headers.get("cookie"))[sessionCookieName()];
}

/** HttpOnly, SameSite=Lax, Path=/ (admin UI and APIs live on different paths), Secure in production. */
export function serializeSessionCookie(value: string, maxAgeSec = SESSION_TTL_SEC): string {
  return [
    `${sessionCookieName()}=${value}`,
    "Path=/",
    `Max-Age=${maxAgeSec}`,
    "HttpOnly",
    "SameSite=Lax",
    ...(isProduction() ? ["Secure"] : []),
  ].join("; ");
}

export function serializeClearedSessionCookie(): string {
  return serializeSessionCookie("", 0) + "; Expires=Thu, 01 Jan 1970 00:00:00 GMT";
}

/**
 * Origin validation for state-changing requests. The Origin header's host must
 * equal the Host the request was sent to. A missing Origin is accepted only if
 * the browser says the request is same-origin (Sec-Fetch-Site).
 */
export function isSameOrigin(
  headers: { get(name: string): string | null },
  requestHost: string | null | undefined,
): boolean {
  const origin = headers.get("origin");
  const hosts = [headers.get("host"), requestHost].filter((h): h is string => !!h);
  if (!origin) return headers.get("sec-fetch-site") === "same-origin";
  if (origin === "null") return false;
  try {
    return hosts.includes(new URL(origin).host);
  } catch {
    return false;
  }
}

export function csrfMatches(headers: { get(name: string): string | null }, expected: string): boolean {
  const provided = headers.get(CSRF_HEADER);
  if (!provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}