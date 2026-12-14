import { describe, expect, it } from "vitest";
import { profilePublicSchema } from "../../db/schemas";
import { detectSocialIcon, resolveSocialIcon } from "../social";

describe("social icons", () => {
  it("detects a site from its address, not from a lookalike", () => {
    expect(detectSocialIcon("https://github.com/example")).toBe("github");
    expect(detectSocialIcon("https://www.linkedin.com/in/example")).toBe("linkedin");
    expect(detectSocialIcon("https://notgithub.com/example")).toBeNull();
    expect(detectSocialIcon("not an address")).toBeNull();
  });

  it("follows the owner's choice, and falls back to text", () => {
    const url = "https://github.com/example";
    expect(resolveSocialIcon({ url, icon: "none" })).toBeNull();
    expect(resolveSocialIcon({ url, icon: "website" })).toEqual({ name: "website" });
    expect(resolveSocialIcon({ url, icon: "custom" })).toEqual({ name: "github" });
    expect(resolveSocialIcon({ url: "https://example.com" })).toBeNull();
  });

  it("stores only a PNG as an uploaded icon", () => {
    const profile = (iconImage: string) => ({ name: "n", headline: "h", identity: "i", bio: "", socialLinks: [{ label: "a", url: "https://a.test", icon: "custom", iconImage }] });
    expect(profilePublicSchema.safeParse(profile("data:image/png;base64,aGk=")).success).toBe(true);
    expect(profilePublicSchema.safeParse(profile("data:image/svg+xml;base64,aGk=")).success).toBe(false);
    expect(profilePublicSchema.safeParse(profile("https://evil.example/x.png")).success).toBe(false);
  });
});
