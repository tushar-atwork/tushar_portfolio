import { afterEach, describe, expect, it, vi } from "vitest";
import { createUploadTicket, getCloudinaryConfig, signParams } from "../cloudinary";
import { MEDIA_TARGETS, publicIdPattern } from "../targets";
import { cloudinaryImageUrl } from "../url";

const config = { cloudName: "democloud", apiKey: "123456", apiSecret: "TOP_SECRET_VALUE" };

describe("signature", () => {
  it("matches Cloudinary's documented example", () => {
    expect(signParams({ timestamp: 1315060510, public_id: "sample_image" }, "abcd")).toBe("b4ad47fb4e25c7bf5f92a20089f9db59bc302313");
  });

  it("signs parameters in sorted order", () => {
    expect(signParams({ b: 2, a: 1 }, "s")).toBe(signParams({ a: 1, b: 2 }, "s"));
  });
});

describe("upload ticket", () => {
  const ticket = createUploadTicket("projects.screenshots", config, 1_700_000_000_000);

  it("pins the folder and formats, and never contains the secret", () => {
    expect(ticket.fields.folder).toBe("portfolio/projects");
    expect(ticket.fields.allowed_formats).not.toContain("svg");
    expect(ticket.uploadUrl).toBe("https://api.cloudinary.com/v1_1/democloud/image/upload");
    expect(JSON.stringify(ticket)).not.toContain(config.apiSecret);
  });

  it("is signed over exactly the pinned parameters (changing the folder invalidates it)", () => {
    const f = ticket.fields;
    const sig = (folder: string) => signParams({ allowed_formats: f.allowed_formats, folder, timestamp: f.timestamp }, config.apiSecret);
    expect(f.signature).toBe(sig("portfolio/projects"));
    expect(f.signature).not.toBe(sig("portfolio/other"));
  });

  it("uses a different folder per target", () => {
    expect(createUploadTicket("profile.avatar", config).fields.folder).toBe("portfolio/profile");
    expect(createUploadTicket("settings.og", config).fields.folder).toBe("portfolio/site");
  });
});

describe("public id and URL safety", () => {
  it("only accepts ids inside the target's own folder", () => {
    const p = publicIdPattern("projects.screenshots");
    expect(p.test("portfolio/projects/abcDEF123456")).toBe(true);
    for (const bad of ["portfolio/ai-lab/abcDEF123456", "other/projects/abcDEF123456", "portfolio/projects/../x", "portfolio/projects/a b", "portfolio/projects/abc", "portfolio/projects/abcDEF123456/extra", "portfolio/projects/abcDEF123456?x=1"]) {
      expect(p.test(bad), bad).toBe(false);
    }
    expect(Object.keys(MEDIA_TARGETS).length).toBe(4);
  });

  it("builds delivery URLs and refuses anything that could inject transformations or paths", () => {
    expect(cloudinaryImageUrl("democloud", "portfolio/projects/abcDEF123456", { width: 400 })).toBe(
      "https://res.cloudinary.com/democloud/image/upload/f_auto,q_auto,w_400,c_limit/portfolio/projects/abcDEF123456",
    );
    expect(cloudinaryImageUrl("democloud", "portfolio/projects/abcDEF123456", { width: 400, height: 300 })).toContain("w_400,h_300,c_fill");
    for (const bad of ["../etc/passwd", "portfolio/projects/x/../../y", "portfolio/projects/abcDEF123456,e_blur", "portfolio/projects/abcDEF123456?x", "https://evil.test/x.png"]) {
      expect(cloudinaryImageUrl("democloud", bad), bad).toBeNull();
    }
    expect(cloudinaryImageUrl("evil/../cloud", "portfolio/projects/abcDEF123456")).toBeNull();
  });
});

describe("config", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("is null unless all three variables are set", () => {
    vi.stubEnv("CLOUDINARY_CLOUD_NAME", "c");
    vi.stubEnv("CLOUDINARY_API_KEY", "");
    vi.stubEnv("CLOUDINARY_API_SECRET", "");
    expect(getCloudinaryConfig()).toBeNull();
  });
});
