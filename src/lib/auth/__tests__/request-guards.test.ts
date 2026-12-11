import { afterEach, describe, expect, it, vi } from "vitest";
import { csrfMatches, isSameOrigin, parseCookies, serializeClearedSessionCookie, serializeSessionCookie } from "../request-guards";

const h = (o: Record<string, string>) => new Headers(o);
afterEach(() => vi.unstubAllEnvs());

describe("cookie attributes", () => {
  it("production: __Host- name, HttpOnly, Secure, SameSite=Lax, Path=/, bounded Max-Age, no Domain", () => {
    vi.stubEnv("NODE_ENV", "production");
    const c = serializeSessionCookie("tok");
    expect(c).toMatch(/^__Host-admin_session=tok;/);
    for (const part of ["Path=/", "HttpOnly", "Secure", "SameSite=Lax", "Max-Age=28800"]) expect(c).toContain(part);
    expect(c).not.toMatch(/Domain=/i);
  });
  it("development: plain name and no Secure flag", () => {
    vi.stubEnv("NODE_ENV", "development");
    const c = serializeSessionCookie("tok");
    expect(c).toMatch(/^admin_session=tok;/);
    expect(c).not.toContain("Secure");
    expect(c).toContain("HttpOnly");
  });
  it("clearing sets Max-Age=0 and an epoch Expires", () => {
    const c = serializeClearedSessionCookie();
    expect(c).toContain("Max-Age=0");
    expect(c).toContain("1970");
    expect(c).toContain("HttpOnly");
  });
  it("parses cookie headers and ignores duplicates after the first", () => {
    expect(parseCookies("a=1; b=2; a=3")).toEqual({ a: "1", b: "2" });
    expect(parseCookies(null)).toEqual({});
    expect(parseCookies("novalue; =x")).toEqual({});
  });
});

describe("isSameOrigin", () => {
  it("accepts a matching Origin host", () => {
    expect(isSameOrigin(h({ origin: "https://site.test", host: "site.test" }), "site.test")).toBe(true);
    expect(isSameOrigin(h({ origin: "http://localhost:3000" }), "localhost:3000")).toBe(true);
  });
  it("rejects a foreign, null or malformed Origin", () => {
    expect(isSameOrigin(h({ origin: "https://evil.test", host: "site.test" }), "site.test")).toBe(false);
    expect(isSameOrigin(h({ origin: "null", host: "site.test" }), "site.test")).toBe(false);
    expect(isSameOrigin(h({ origin: "garbage", host: "site.test" }), "site.test")).toBe(false);
    expect(isSameOrigin(h({ origin: "https://site.test.evil.test", host: "site.test" }), "site.test")).toBe(false);
  });
  it("without Origin, only a same-origin Fetch Metadata value passes", () => {
    expect(isSameOrigin(h({ host: "site.test" }), "site.test")).toBe(false);
    expect(isSameOrigin(h({ "sec-fetch-site": "same-origin" }), "site.test")).toBe(true);
    expect(isSameOrigin(h({ "sec-fetch-site": "cross-site" }), "site.test")).toBe(false);
  });
});

describe("csrfMatches", () => {
  it("requires the exact token", () => {
    expect(csrfMatches(h({ "x-csrf-token": "abc" }), "abc")).toBe(true);
    expect(csrfMatches(h({ "x-csrf-token": "abd" }), "abc")).toBe(false);
    expect(csrfMatches(h({ "x-csrf-token": "ab" }), "abc")).toBe(false);
    expect(csrfMatches(h({}), "abc")).toBe(false);
  });
});