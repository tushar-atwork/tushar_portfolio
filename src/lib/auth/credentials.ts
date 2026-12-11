import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";

/** Constant-time username comparison (digests have equal length, so no length leak). */
export function usernameMatches(supplied: string, configured: string): boolean {
  const a = createHash("sha256").update(supplied).digest();
  const b = createHash("sha256").update(configured).digest();
  return timingSafeEqual(a, b);
}

/**
 * Guard against shipping the temporary development credentials to the real
 * production deployment. Preview and local environments are not blocked.
 */
export const DEV_PLACEHOLDER_USERNAMES = new Set(["admin"]);

export function isUnsafeProductionUsername(configured: string, vercelEnv: string | undefined): boolean {
  return vercelEnv === "production" && DEV_PLACEHOLDER_USERNAMES.has(configured.toLowerCase());
}