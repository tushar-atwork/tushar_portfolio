import "server-only";
import { createHmac } from "node:crypto";
import { getClientIp, type HeaderReader } from "../client-ip.ts";
import { getCollections } from "../db/collections.ts";
import { parseEnvSubset } from "../env.ts";
import { captureException } from "../monitoring.ts";
import { MongoCounterStore, type CounterStore } from "./store.ts";

/**
 * MongoDB-backed fixed-window rate limiter and daily budget counters.
 *
 * Failure policy (all limiters): if the counter store is unreachable, the
 * client IP cannot be determined, or the secret is misconfigured, the request
 * is DENIED with reason "unavailable". There is no fallback that allows the
 * request and no in-memory fallback. Callers map "unavailable" to a controlled
 * 503 (chat, contact) or a plain denial (login, upload) via rateLimitResponse().
 *
 * Trade-off: fixed windows permit a burst of up to 2x the limit across a
 * window boundary. Login additionally uses a long window to bound this.
 */

export type RatePolicy = { limit: number; windowSec: number };

export const RATE_POLICIES = {
  // Admin login: strict. Per IP, per IP over a longer window, and per account.
  adminLoginIpShort: { limit: 5, windowSec: 60 },
  adminLoginIpLong: { limit: 20, windowSec: 3600 },
  adminLoginAccount: { limit: 10, windowSec: 900 },
  // Visitor chat (global daily budget is a separate counter, see consumeBudget).
  aiChatIp: { limit: 20, windowSec: 3600 },
  // Extra, admin-configured chat cap. Only ever stricter than aiChatIp (see maxLimit).
  aiChatIpConfigured: { limit: 20, windowSec: 3600 },
  // Contact form.
  contactIp: { limit: 5, windowSec: 3600 },
  contactPrepareIp: { limit: 20, windowSec: 3600 },
  // Admin uploads, per admin session.
  uploadSession: { limit: 30, windowSec: 600 },
} as const satisfies Record<string, RatePolicy>;

export type RateLimitName = keyof typeof RATE_POLICIES;

export type RateLimitResult =
  | { ok: true; remaining: null; resetAt: Date }
  | { ok: false; reason: "limited"; retryAfterSec: number }
  | { ok: false; reason: "unavailable"; retryAfterSec: number; detail: "store_error" | "no_client_ip" | "config_error" };

const UNAVAILABLE_RETRY_SEC = 30;

export type LimiterDeps = {
  /** Override the counter store (tests). Production always uses MongoDB. */
  store?: CounterStore;
  /** Override the clock, in epoch ms (tests). */
  now?: number;
  /** Override the identifier-hashing secret (tests). */
  secret?: string;
  /** Lower the policy limit (admin settings). A higher value is ignored. */
  maxLimit?: number;
};

/** Identifiers are HMAC-hashed so raw IPs/emails never reach the database. */
export function hashIdentifier(secret: string, limiter: string, identifier: string): string {
  return createHmac("sha256", secret).update(`${limiter}|${identifier}`).digest("hex").slice(0, 32);
}

export function windowBounds(nowMs: number, windowSec: number) {
  const windowMs = windowSec * 1000;
  const index = Math.floor(nowMs / windowMs);
  return { index, endMs: (index + 1) * windowMs };
}

async function resolveDeps(
  deps: LimiterDeps,
  needSecret = true,
): Promise<{ store: CounterStore; secret: string; now: number }> {
  const secret = deps.secret ?? (needSecret ? parseEnvSubset(["IP_HASH_SECRET"], process.env).IP_HASH_SECRET : "");
  const store = deps.store ?? new MongoCounterStore((await getCollections()).usageCounters);
  return { store, secret, now: deps.now ?? Date.now() };
}

function unavailable(detail: "store_error" | "no_client_ip" | "config_error", error?: unknown): RateLimitResult {
  if (error !== undefined) captureException(error, { area: "rate-limit", detail });
  return { ok: false, reason: "unavailable", retryAfterSec: UNAVAILABLE_RETRY_SEC, detail };
}

/** Check and consume one unit of a named limiter for an identifier (IP, account, session). */
export async function checkRateLimit(
  name: RateLimitName,
  identifier: string,
  deps: LimiterDeps = {},
): Promise<RateLimitResult> {
  let resolved;
  try {
    resolved = await resolveDeps(deps);
  } catch (error) {
    return unavailable("config_error", error);
  }
  const { store, secret, now } = resolved;
  const policy: RatePolicy = RATE_POLICIES[name];
  const { index, endMs } = windowBounds(now, policy.windowSec);
  const key = `rl:${name}:${hashIdentifier(secret, name, identifier)}:${index}`;
  try {
    const { allowed } = await store.incrementIfWithinLimit({
      key,
      amount: 1,
      limit: Math.min(policy.limit, deps.maxLimit ?? policy.limit),
      // Keep the document slightly past the window so TTL sweep lag never matters:
      // correctness comes from the window index in the key, not from deletion.
      expireAt: new Date(endMs + 60_000),
    });
    if (allowed) return { ok: true, remaining: null, resetAt: new Date(endMs) };
    return { ok: false, reason: "limited", retryAfterSec: Math.max(1, Math.ceil((endMs - now) / 1000)) };
  } catch (error) {
    return unavailable("store_error", error);
  }
}

/** Per-request helper: derives the client IP from trusted Vercel headers only. */
export async function checkIpRateLimit(
  name: RateLimitName,
  headers: HeaderReader,
  deps: LimiterDeps = {},
): Promise<RateLimitResult> {
  const ip = getClientIp(headers);
  if (!ip) return unavailable("no_client_ip");
  return checkRateLimit(name, ip, deps);
}

/**
 * Daily budget (e.g. total AI requests or tokens per UTC day). Consumes
 * `amount` only if it fits within `limit`; otherwise denies without consuming.
 */
export async function consumeDailyBudget(
  budget: string,
  amount: number,
  limit: number,
  deps: LimiterDeps = {},
): Promise<RateLimitResult> {
  let resolved;
  try {
    resolved = await resolveDeps(deps, false);
  } catch (error) {
    return unavailable("config_error", error);
  }
  const { store, now } = resolved;
  const day = new Date(now).toISOString().slice(0, 10);
  const endMs = Date.parse(`${day}T00:00:00.000Z`) + 86_400_000;
  try {
    const { allowed } = await store.incrementIfWithinLimit({
      key: `budget:${budget}:${day}`,
      amount,
      limit,
      expireAt: new Date(endMs + 3600_000),
    });
    if (allowed) return { ok: true, remaining: null, resetAt: new Date(endMs) };
    return { ok: false, reason: "limited", retryAfterSec: Math.max(1, Math.ceil((endMs - now) / 1000)) };
  } catch (error) {
    return unavailable("store_error", error);
  }
}

/**
 * Standard HTTP mapping. "limited" -> 429. "unavailable" -> controlled 503 with
 * a friendly message; for login and uploads this is still a denial (fail closed).
 */
export function rateLimitResponse(result: Exclude<RateLimitResult, { ok: true }>): Response {
  const limited = result.reason === "limited";
  return Response.json(
    {
      error: limited ? "rate_limited" : "temporarily_unavailable",
      message: limited
        ? "Too many requests. Please try again later."
        : "This feature is temporarily unavailable. Please try again shortly.",
    },
    {
      status: limited ? 429 : 503,
      headers: { "Retry-After": String(result.retryAfterSec), "Cache-Control": "no-store" },
    },
  );
}
