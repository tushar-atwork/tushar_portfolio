import { describe, expect, it } from "vitest";
import { getClientIp } from "../client-ip";

const h = (o: Record<string, string>) => ({ get: (n: string) => o[n.toLowerCase()] ?? null });
const vercel = { vercel: true, development: false };
const dev = { vercel: false, development: true };
const other = { vercel: false, development: false };

describe("getClientIp", () => {
  it("uses x-vercel-forwarded-for on Vercel", () => {
    expect(getClientIp(h({ "x-vercel-forwarded-for": "203.0.113.9" }), vercel)).toBe("203.0.113.9");
  });
  it("ignores spoofable x-forwarded-for on Vercel", () => {
    expect(getClientIp(h({ "x-forwarded-for": "6.6.6.6, 203.0.113.9" }), vercel)).toBeNull();
  });
  it("falls back to x-real-ip on Vercel", () => {
    expect(getClientIp(h({ "x-real-ip": "198.51.100.4" }), vercel)).toBe("198.51.100.4");
  });
  it("rejects malformed values", () => {
    expect(getClientIp(h({ "x-vercel-forwarded-for": "not-an-ip" }), vercel)).toBeNull();
    expect(getClientIp(h({}), vercel)).toBeNull();
  });
  it("supports IPv6", () => {
    expect(getClientIp(h({ "x-vercel-forwarded-for": "2001:db8::1" }), vercel)).toBe("2001:db8::1");
  });
  it("never trusts headers in development", () => {
    expect(getClientIp(h({ "x-vercel-forwarded-for": "1.2.3.4" }), dev)).toBe("127.0.0.1");
  });
  it("returns null off-Vercel in production so callers fail closed", () => {
    expect(getClientIp(h({ "x-vercel-forwarded-for": "1.2.3.4", "x-forwarded-for": "1.2.3.4" }), other)).toBeNull();
  });
});
