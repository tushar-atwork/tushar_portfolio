import { describe, expect, it } from "vitest";
import { buildCsp, securityHeaders } from "../security-headers";

describe("security headers", () => {
  it("sets a strict production CSP", () => {
    const csp = buildCsp(false);
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("upgrade-insecure-requests");
    expect(csp).not.toContain("unsafe-eval");
  });
  it("allows eval only in development", () => {
    expect(buildCsp(true)).toContain("'unsafe-eval'");
  });
  it("includes the expected baseline headers", () => {
    const keys = securityHeaders(false).map((h) => h.key);
    for (const k of ["Content-Security-Policy", "Strict-Transport-Security", "X-Content-Type-Options",
      "X-Frame-Options", "Referrer-Policy", "Permissions-Policy", "Cross-Origin-Opener-Policy"]) {
      expect(keys).toContain(k);
    }
  });
});
