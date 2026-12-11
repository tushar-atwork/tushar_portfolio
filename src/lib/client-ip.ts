import { isIP } from "node:net";

/**
 * Client IP detection that trusts ONLY Vercel-provided request information.
 *
 * On Vercel, the platform sets `x-vercel-forwarded-for` (and overwrites
 * `x-forwarded-for` / `x-real-ip`) so a client cannot spoof them. Outside
 * Vercel those headers are attacker-controlled, so:
 *   - on Vercel (VERCEL=1): use x-vercel-forwarded-for, then x-real-ip;
 *   - local development: a fixed loopback value (never trust headers);
 *   - anywhere else (incl. production off-Vercel): return null, and callers
 *     for security-sensitive limiters must FAIL CLOSED.
 *
 * We never read the client-supplied left-most `x-forwarded-for` entries.
 */

export type HeaderReader = { get(name: string): string | null };
export type IpContext = { vercel: boolean; development: boolean };

export function defaultIpContext(): IpContext {
  return {
    vercel: process.env.VERCEL === "1",
    development: process.env.NODE_ENV === "development",
  };
}

function normalize(raw: string | null): string | null {
  if (!raw) return null;
  // Vercel sends a single address; take the first entry defensively.
  const first = raw.split(",")[0]?.trim();
  if (!first) return null;
  return isIP(first) ? first : null;
}

export function getClientIp(
  headers: HeaderReader,
  ctx: IpContext = defaultIpContext(),
): string | null {
  if (ctx.vercel) {
    return normalize(headers.get("x-vercel-forwarded-for")) ?? normalize(headers.get("x-real-ip"));
  }
  if (ctx.development) return "127.0.0.1";
  return null;
}
