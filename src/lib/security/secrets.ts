/**
 * Encryption for secrets the owner saves through the admin area (AES-256-GCM).
 * The key is derived from SESSION_SECRET, so a copy of the database alone does
 * not reveal them. Changing SESSION_SECRET makes saved secrets unreadable.
 */
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

export type Sealed = { v: 1; iv: string; tag: string; data: string };

const keyFrom = (secret: string) => Buffer.from(hkdfSync("sha256", secret, "portfolio", "admin-saved-secret", 32));

export function seal(plain: string, secret: string): Sealed {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFrom(secret), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return { v: 1, iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64"), data: data.toString("base64") };
}

/** null when the value was sealed with another secret or has been altered. */
export function open(sealed: Sealed, secret: string): string | null {
  try {
    const decipher = createDecipheriv("aes-256-gcm", keyFrom(secret), Buffer.from(sealed.iv, "base64"), { authTagLength: 16 });
    decipher.setAuthTag(Buffer.from(sealed.tag, "base64"));
    return Buffer.concat([decipher.update(Buffer.from(sealed.data, "base64")), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
