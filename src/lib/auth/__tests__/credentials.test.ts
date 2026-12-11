import { describe, expect, it } from "vitest";
import { isUnsafeProductionUsername, usernameMatches } from "../credentials";

describe("usernameMatches", () => {
  it("matches only the exact username (case-sensitive)", () => {
    expect(usernameMatches("site-owner", "site-owner")).toBe(true);
    expect(usernameMatches("Site-Owner", "site-owner")).toBe(false);
    expect(usernameMatches("site-owner ", "site-owner")).toBe(false);
    expect(usernameMatches("", "site-owner")).toBe(false);
    expect(usernameMatches("x".repeat(500), "site-owner")).toBe(false);
  });
});

describe("isUnsafeProductionUsername", () => {
  it("blocks the development placeholder only on the production deployment", () => {
    expect(isUnsafeProductionUsername("admin", "production")).toBe(true);
    expect(isUnsafeProductionUsername("Admin", "production")).toBe(true);
    expect(isUnsafeProductionUsername("admin", "preview")).toBe(false);
    expect(isUnsafeProductionUsername("admin", "development")).toBe(false);
    expect(isUnsafeProductionUsername("admin", undefined)).toBe(false);
    expect(isUnsafeProductionUsername("site-owner", "production")).toBe(false);
  });
});