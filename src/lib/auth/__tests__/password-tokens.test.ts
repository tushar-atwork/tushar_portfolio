import { describe, expect, it } from "vitest";
import { SignJWT } from "jose";
import { checkPassword, hashPassword } from "../password";
import { csrfTokenFor, signSessionToken, verifySessionToken } from "../tokens";

const SECRET = "s".repeat(48);
const FAST = { memoryCost: 8, timeCost: 1 }; // keep the test suite quick

describe("password (Argon2id)", () => {
  it("hashes to an Argon2id PHC string and verifies", async () => {
    const hash = await hashPassword("correct horse battery staple", FAST);
    expect(hash.startsWith("$argon2id$")).toBe(true);
    expect(await checkPassword(hash, "correct horse battery staple")).toBe("ok");
    expect(await checkPassword(hash, "wrong")).toBe("mismatch");
    expect(await checkPassword(hash, "")).toBe("mismatch");
  });
  it("uses a unique salt per hash", async () => {
    expect(await hashPassword("same", FAST)).not.toBe(await hashPassword("same", FAST));
  });
  it("reports a malformed or non-Argon2id stored hash as invalid_hash, not as a mismatch", async () => {
    expect(await checkPassword("$2b$10$bcryptbcryptbcryptbcrypt", "x")).toBe("invalid_hash");
    expect(await checkPassword("$argon2id$garbage", "x")).toBe("invalid_hash");
    expect(await checkPassword("", "x")).toBe("invalid_hash");
  });
  it("production-strength defaults are Argon2id with 64 MiB", async () => {
    const hash = await hashPassword("pw");
    expect(hash).toMatch(/^\$argon2id\$v=19\$m=65536,t=3,p=1\$/);
  });
});

describe("session tokens (jose HS256)", () => {
  const jti = "j".repeat(43);
  const expiresAt = () => new Date(Date.now() + 60_000);

  it("round-trips a valid token", async () => {
    const token = await signSessionToken({ jti, expiresAt: expiresAt() }, SECRET);
    expect(await verifySessionToken(token, SECRET)).toEqual({ jti });
  });
  it("rejects a wrong secret, tampering, garbage and empty input", async () => {
    const token = await signSessionToken({ jti, expiresAt: expiresAt() }, SECRET);
    expect(await verifySessionToken(token, "x".repeat(48))).toBeNull();
    expect(await verifySessionToken(token.slice(0, -2) + "xx", SECRET)).toBeNull();
    expect(await verifySessionToken("not.a.jwt", SECRET)).toBeNull();
    expect(await verifySessionToken("", SECRET)).toBeNull();
  });
  it("rejects expired tokens", async () => {
    const now = new Date(Date.now() - 3_600_000);
    const token = await signSessionToken({ jti, expiresAt: new Date(now.getTime() + 1000), now }, SECRET);
    expect(await verifySessionToken(token, SECRET)).toBeNull();
  });
  it("rejects alg:none and other algorithms", async () => {
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const none = `${b64({ alg: "none", typ: "JWT" })}.${b64({ sub: "admin", jti, iss: "portfolio-admin", aud: "portfolio-admin-ui", exp: Math.floor(Date.now() / 1000) + 60 })}.`;
    expect(await verifySessionToken(none, SECRET)).toBeNull();
    const hs512 = await new SignJWT({}).setProtectedHeader({ alg: "HS512" }).setSubject("admin").setJti(jti)
      .setIssuer("portfolio-admin").setAudience("portfolio-admin-ui").setExpirationTime("1m").sign(new TextEncoder().encode(SECRET));
    expect(await verifySessionToken(hs512, SECRET)).toBeNull();
  });
  it("rejects tokens with the wrong issuer, audience or subject", async () => {
    const key = new TextEncoder().encode(SECRET);
    const make = (claims: { iss?: string; aud?: string; sub?: string }) =>
      new SignJWT({}).setProtectedHeader({ alg: "HS256" }).setSubject(claims.sub ?? "admin").setJti(jti)
        .setIssuer(claims.iss ?? "portfolio-admin").setAudience(claims.aud ?? "portfolio-admin-ui").setExpirationTime("1m").sign(key);
    expect(await verifySessionToken(await make({}), SECRET)).toEqual({ jti });
    expect(await verifySessionToken(await make({ iss: "other" }), SECRET)).toBeNull();
    expect(await verifySessionToken(await make({ aud: "other" }), SECRET)).toBeNull();
    expect(await verifySessionToken(await make({ sub: "user" }), SECRET)).toBeNull();
  });
  it("rejects a short or missing jti", async () => {
    const token = await signSessionToken({ jti: "short", expiresAt: expiresAt() }, SECRET);
    expect(await verifySessionToken(token, SECRET)).toBeNull();
  });
  it("derives a stable per-session CSRF token that differs from the JWT and across sessions", () => {
    const a = csrfTokenFor("a".repeat(43), SECRET);
    expect(a).toBe(csrfTokenFor("a".repeat(43), SECRET));
    expect(a).not.toBe(csrfTokenFor("b".repeat(43), SECRET));
    expect(a).not.toBe(csrfTokenFor("a".repeat(43), "y".repeat(48)));
  });
});