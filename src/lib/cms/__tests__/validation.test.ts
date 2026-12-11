import { describe, expect, it } from "vitest";
import { prepareSettingsUpdate, prepareWrite } from "../validation";

const project = {
  slug: "my-project", title: "My project", summary: "s", problem: "", solution: "", myContribution: "",
  technologies: ["ts"], features: [], architectureOverview: "", featured: false, order: 1,
};

describe("prepareWrite", () => {
  it("accepts a valid create and fills defaults", () => {
    const r = prepareWrite("projects", null, project);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data.adminNotes).toBe("");
  });

  it.each(["status", "publishedAt", "createdAt", "updatedAt", "_id", "screenshots", "bogus"])(
    "rejects the non-editable field %s",
    (key) => {
      const r = prepareWrite("projects", null, { ...project, [key]: key === "status" ? "published" : "x" });
      expect(r.ok).toBe(false);
    },
  );

  it("rejects a bad slug, bad url and non-object bodies", () => {
    expect(prepareWrite("projects", null, { ...project, slug: "Bad Slug" }).ok).toBe(false);
    expect(prepareWrite("projects", null, { ...project, liveUrl: "javascript:alert(1)" }).ok).toBe(false);
    expect(prepareWrite("projects", null, [] as unknown).ok).toBe(false);
    expect(prepareWrite("projects", null, null).ok).toBe(false);
  });

  it("update: only changed keys are set; other fields are untouched", () => {
    const r = prepareWrite("projects", { ...project, adminNotes: "keep" }, { title: "New title" });
    expect(r).toMatchObject({ ok: true, set: { title: "New title" }, unset: [], changedFields: ["title"] });
    if (r.ok) expect(Object.keys(r.set)).toEqual(["title"]);
  });

  it("update: an invalid change is rejected even though the stored record is valid", () => {
    expect(prepareWrite("projects", project, { order: 1.5 }).ok).toBe(false);
  });

  it("clearable optional fields are unset when empty or null; others keep empty strings", () => {
    const r = prepareWrite("projects", { ...project, liveUrl: "https://x.test" }, { liveUrl: "", problem: "" });
    expect(r).toMatchObject({ ok: true, unset: ["liveUrl"] });
    if (r.ok) expect(r.set).toEqual({ problem: "" });
  });

  it("seo is merged so an image id (Phase 5) survives text edits", () => {
    const r = prepareWrite("projects", { ...project, seo: { title: "t", ogImagePublicId: "cld/og" } }, { seo: { description: "d", title: "" } });
    expect(r).toMatchObject({ ok: true, set: { seo: { description: "d", ogImagePublicId: "cld/og" } } });
    if (r.ok) expect((r.set.seo as Record<string, unknown>).title).toBeUndefined();
  });

  it("experience: end before start is rejected", () => {
    const base = { role: "r", organization: "o", startDate: "2022-05", summary: "s", highlights: [], order: 0, current: false };
    expect(prepareWrite("experience", null, { ...base, endDate: "2021-01" }).ok).toBe(false);
    expect(prepareWrite("experience", null, { ...base, endDate: "2023-01" }).ok).toBe(true);
  });

  it("notes: approvedForPublicChat defaults to false", () => {
    const r = prepareWrite("notes", null, { title: "t", content: "c", tags: [] });
    expect(r.ok && r.data.approvedForPublicChat).toBe(false);
  });

  it("profile: avatar is not editable", () => {
    const base = { name: "n", headline: "h", identity: "i", bio: "", socialLinks: [] };
    expect(prepareWrite("profile", null, base).ok).toBe(true);
    expect(prepareWrite("profile", null, { ...base, avatar: { publicId: "x", alt: "" } }).ok).toBe(false);
  });
});

describe("prepareSettingsUpdate", () => {
  const nodes = [{ id: "about", label: "About", position: [0, 0, 0], enabled: true }];
  const scene = { nodes, cameraDistance: 12, cameraFov: 55, starCount: 100 };

  it("accepts sections and keeps the stored OG image id", () => {
    const r = prepareSettingsUpdate({ seo: { ogImagePublicId: "cld/og" } }, { seo: { siteTitle: "T", description: "D" }, scene });
    expect(r).toMatchObject({ ok: true, set: { seo: { siteTitle: "T", ogImagePublicId: "cld/og" } } });
  });

  it("rejects unknown sections, duplicate node ids, out-of-range values and empty bodies", () => {
    expect(prepareSettingsUpdate({}, { evil: 1 }).ok).toBe(false);
    expect(prepareSettingsUpdate({}, { scene: { ...scene, nodes: [...nodes, ...nodes] } }).ok).toBe(false);
    expect(prepareSettingsUpdate({}, { scene: { ...scene, cameraFov: 500 } }).ok).toBe(false);
    expect(prepareSettingsUpdate({}, { chat: { maxInputChars: -1 } }).ok).toBe(false);
    expect(prepareSettingsUpdate({}, {}).ok).toBe(false);
  });
});
