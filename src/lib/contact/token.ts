import "server-only";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import type { ContactInput } from "./schema.ts";

/**
 * Confirmation token: proves the visitor reviewed THIS exact content and pressed
 * Send. Bound to a hash of the content, short-lived, and single-use (the jti is
 * stored under a unique index when the message is saved).
 */
export const CONFIRM_TTL_SEC = 15 * 60;
const ISSUER = "portfolio-contact";
const AUDIENCE = "portfolio-contact-confirm";

const key = (secret: string) =>
  new TextEncoder().encode(createHmac("sha256", secret).update("contact-confirm-key").digest("hex"));

export const contentHash = (c: ContactInput) =>
  createHash("sha256").update(JSON.stringify([c.name, c.email.toLowerCase(), c.message])).digest("hex");

export async function signConfirmToken(content: ContactInput, secret: string, now = new Date()): Promise<{ token: string; jti: string }> {
  const jti = randomBytes(24).toString("base64url");
  const iat = Math.floor(now.getTime() / 1000);
  const token = await new SignJWT({ h: contentHash(content) })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setJti(jti)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt(iat)
    .setExpirationTime(iat + CONFIRM_TTL_SEC)
    .sign(key(secret));
  return { token, jti };
}

/** Returns the jti when the token is valid AND matches this content; otherwise null. */
export async function verifyConfirmToken(token: string, content: ContactInput, secret: string, now?: Date): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, key(secret), {
      algorithms: ["HS256"], issuer: ISSUER, audience: AUDIENCE, ...(now ? { currentDate: now } : {}),
    });
    if (typeof payload.jti !== "string" || payload.jti.length < 16) return null;
    return payload.h === contentHash(content) ? payload.jti : null;
  } catch {
    return null;
  }
}
