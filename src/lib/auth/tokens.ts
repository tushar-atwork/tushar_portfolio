import "server-only";
import { createHmac } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";

const ISSUER = "portfolio-admin";
const AUDIENCE = "portfolio-admin-ui";

const key = (secret: string) => new TextEncoder().encode(secret);

export async function signSessionToken(args: { jti: string; expiresAt: Date; now?: Date }, secret: string): Promise<string> {
  const issuedAt = Math.floor((args.now ?? new Date()).getTime() / 1000);
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject("admin")
    .setJti(args.jti)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt(issuedAt)
    .setExpirationTime(Math.floor(args.expiresAt.getTime() / 1000))
    .sign(key(secret));
}

/** Returns the session id, or null for ANY invalid token (bad signature, alg, issuer, expired, ...). */
export async function verifySessionToken(token: string, secret: string, now?: Date): Promise<{ jti: string } | null> {
  try {
    const { payload } = await jwtVerify(token, key(secret), {
      algorithms: ["HS256"],
      issuer: ISSUER,
      audience: AUDIENCE,
      subject: "admin",
      ...(now ? { currentDate: now } : {}),
    });
    return typeof payload.jti === "string" && payload.jti.length >= 16 ? { jti: payload.jti } : null;
  } catch {
    return null;
  }
}

/**
 * Per-session CSRF token, derived (not stored) so it survives page refreshes
 * and dies with the session. Domain-separated from the JWT signature.
 */
export function csrfTokenFor(jti: string, secret: string): string {
  return createHmac("sha256", secret).update(`csrf|${jti}`).digest("base64url");
}