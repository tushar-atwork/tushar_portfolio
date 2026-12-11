import { describe, expect, it } from "vitest";
import { parseServerEnv } from "../env";

const valid = {
  NODE_ENV: "production",
  MONGODB_URI: "mongodb+srv://u:p@cluster.mongodb.net/",
  SESSION_SECRET: "s".repeat(32),
  IP_HASH_SECRET: "i".repeat(32),
  ADMIN_PATH: "private-door-42",
  ADMIN_USERNAME: "site-owner",
  ADMIN_PASSWORD_HASH: "$argon2id$v=19$m=65536,t=3,p=4$abc$def",
};

describe("parseServerEnv", () => {
  it("accepts a valid configuration and applies defaults", () => {
    const env = parseServerEnv(valid);
    expect(env.MONGODB_DB).toBe("portfolio");
    expect(env.AI_ENABLED).toBe(true);
  });
  it("rejects short secrets without echoing their values", () => {
    expect(() => parseServerEnv({ ...valid, SESSION_SECRET: "short-secret-value" })).toThrow(/SESSION_SECRET/);
    try {
      parseServerEnv({ ...valid, SESSION_SECRET: "short-secret-value" });
    } catch (e) {
      expect(String(e)).not.toContain("short-secret-value");
    }
  });
  it("validates ADMIN_USERNAME shape and requires it", () => {
    expect(() => parseServerEnv({ ...valid, ADMIN_USERNAME: "ab" })).toThrow(/ADMIN_USERNAME/);
    expect(() => parseServerEnv({ ...valid, ADMIN_USERNAME: "has space" })).toThrow(/ADMIN_USERNAME/);
    const without: Record<string, string | undefined> = { ...valid };
    delete without.ADMIN_USERNAME;
    expect(() => parseServerEnv(without)).toThrow(/ADMIN_USERNAME/);
  });
  it("rejects non-Argon2id hashes", () => {
    expect(() => parseServerEnv({ ...valid, ADMIN_PASSWORD_HASH: "$2b$10$bcrypt" })).toThrow(/ADMIN_PASSWORD_HASH/);
  });
  it("rejects weak or reserved ADMIN_PATH", () => {
    expect(() => parseServerEnv({ ...valid, ADMIN_PATH: "admin" })).toThrow(/ADMIN_PATH/);
    expect(() => parseServerEnv({ ...valid, ADMIN_PATH: "has/slash-in-it" })).toThrow(/ADMIN_PATH/);
  });
  it("reports every missing core variable", () => {
    expect(() => parseServerEnv({ NODE_ENV: "production" })).toThrow(/MONGODB_URI[\s\S]*SESSION_SECRET/);
  });
});
