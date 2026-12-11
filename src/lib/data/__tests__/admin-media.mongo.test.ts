import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { closeMongoClient } from "../../db/client";
import { collectionsFor } from "../../db/collections";
import { ensureIndexes } from "../../db/indexes";
import { seedDatabase } from "../../db/seed";
import { openTestDb, testMongoUri, type TestDb } from "../../../test/mongo";
import type { CloudinaryResource } from "../../media/cloudinary";
import * as admin from "../admin";
import { getImages, setImages, type ResourceLookup } from "../admin-media";
import * as publicData from "../public";

let t: TestDb;
beforeAll(async () => {
  t = await openTestDb("adminmedia");
  await ensureIndexes(t.db);
});
afterAll(async () => {
  await closeMongoClient();
  await t.cleanup();
});
beforeEach(async () => {
  vi.stubEnv("MONGODB_URI", testMongoUri());
  vi.stubEnv("MONGODB_DB", t.db.databaseName);
  const c = collectionsFor(t.db);
  await Promise.all([c.projects.deleteMany({}), c.profile.deleteMany({}), c.settings.deleteMany({}), c.auditLogs.deleteMany({})]);
});
afterEach(() => vi.unstubAllEnvs());

const ID1 = "portfolio/projects/abcDEF123456";
const ID2 = "portfolio/projects/ghiJKL789012";
const meta = (over: Partial<CloudinaryResource> = {}): CloudinaryResource => ({ publicId: ID1, format: "png", bytes: 1000, width: 800, height: 600, ...over });
const lookup = (over: Partial<CloudinaryResource> | null = {}): ResourceLookup => async (id) => (over === null ? null : meta({ publicId: id, ...over }));

async function mkProject() {
  const r = await admin.createContent("projects", {
    slug: "p", title: "P", summary: "s", problem: "", solution: "", myContribution: "", technologies: [], features: [],
    architectureOverview: "", featured: false, order: 0,
  });
  if (!r.ok) throw new Error("create");
  return r.id;
}

describe("project screenshots", () => {
  it("attaches verified images with Cloudinary-reported size, and keeps them visible publicly after publish", async () => {
    const id = await mkProject();
    const r = await setImages("projects.screenshots", id, [{ publicId: ID1, alt: "Home page" }, { publicId: ID2, alt: "Admin", caption: "Dashboard" }], lookup());
    expect(r).toMatchObject({ ok: true, removed: [] });
    expect(await getImages("projects.screenshots", id)).toEqual([
      { publicId: ID1, alt: "Home page", width: 800, height: 600 },
      { publicId: ID2, alt: "Admin", caption: "Dashboard", width: 800, height: 600 },
    ]);
    await admin.setContentStatus("projects", id, "published");
    expect((await publicData.getPublishedProjectBySlug("p", t.db))?.screenshots).toHaveLength(2);
  });

  it("reorder and edit alt do not call Cloudinary again; removed ids are reported", async () => {
    const id = await mkProject();
    await setImages("projects.screenshots", id, [{ publicId: ID1, alt: "a" }, { publicId: ID2, alt: "b" }], lookup());
    const never: ResourceLookup = async () => { throw new Error("must not be called"); };
    const r = await setImages("projects.screenshots", id, [{ publicId: ID2, alt: "b2" }], never);
    expect(r).toMatchObject({ ok: true, removed: [ID1] });
    expect((await getImages("projects.screenshots", id))?.[0]).toMatchObject({ publicId: ID2, alt: "b2", width: 800 });
  });

  it("rejects foreign folders, missing alt, duplicates, too many, unknown fields", async () => {
    const id = await mkProject();
    const bad = (images: unknown) => setImages("projects.screenshots", id, images, lookup());
    expect(await bad([{ publicId: "portfolio/ai-lab/abcDEF123456", alt: "x" }])).toMatchObject({ ok: false, code: "validation" });
    expect(await bad([{ publicId: "https://evil.test/a.png", alt: "x" }])).toMatchObject({ ok: false, code: "validation" });
    expect(await bad([{ publicId: ID1, alt: "" }])).toMatchObject({ ok: false, code: "validation" });
    expect(await bad([{ publicId: ID1, alt: "a" }, { publicId: ID1, alt: "b" }])).toMatchObject({ ok: false, code: "validation" });
    expect(await bad([{ publicId: ID1, alt: "a", width: 99999 }])).toMatchObject({ ok: false, code: "validation" });
    expect(await bad(Array.from({ length: 21 }, (_, i) => ({ publicId: `portfolio/projects/abcDEF${String(i).padStart(6, "0")}`, alt: "a" })))).toMatchObject({ ok: false });
    expect(await getImages("projects.screenshots", id)).toEqual([]);
  });

  it("verifies against Cloudinary: missing, wrong format, oversize, huge pixels, lookup outage", async () => {
    const id = await mkProject();
    const one = [{ publicId: ID1, alt: "a" }];
    expect(await setImages("projects.screenshots", id, one, lookup(null))).toMatchObject({ ok: false, code: "validation" });
    expect(await setImages("projects.screenshots", id, one, lookup({ format: "svg" }))).toMatchObject({ ok: false, code: "validation" });
    expect(await setImages("projects.screenshots", id, one, lookup({ bytes: 11 * 1024 * 1024 }))).toMatchObject({ ok: false, code: "validation" });
    expect(await setImages("projects.screenshots", id, one, lookup({ width: 10000, height: 10000 }))).toMatchObject({ ok: false, code: "validation" });
    expect(await setImages("projects.screenshots", id, one, async () => { throw new Error("down"); })).toMatchObject({ ok: false, code: "lookup_failed" });
    expect(await getImages("projects.screenshots", id)).toEqual([]);
  });

  it("does not touch other fields, and bad ids are handled", async () => {
    const id = await mkProject();
    await setImages("projects.screenshots", id, [{ publicId: ID1, alt: "a" }], lookup());
    expect((await collectionsFor(t.db).projects.findOne({ slug: "p" }))?.title).toBe("P");
    expect(await setImages("projects.screenshots", "nope", [], lookup())).toMatchObject({ code: "invalid_id" });
    expect(await setImages("projects.screenshots", "0".repeat(24), [], lookup())).toMatchObject({ code: "not_found" });
  });

  it("a later text edit keeps the images", async () => {
    const id = await mkProject();
    await setImages("projects.screenshots", id, [{ publicId: ID1, alt: "a" }], lookup());
    await admin.updateContent("projects", id, { title: "Renamed" });
    expect(await getImages("projects.screenshots", id)).toHaveLength(1);
  });
});

describe("single-image targets", () => {
  it("profile avatar: set, replace, clear, max one", async () => {
    await admin.saveProfile({ name: "T", headline: "H", identity: "I", bio: "", socialLinks: [] });
    const A = "portfolio/profile/abcDEF123456";
    expect(await setImages("profile.avatar", undefined, [{ publicId: A, alt: "Portrait" }], lookup())).toMatchObject({ ok: true });
    expect((await getImages("profile.avatar"))?.[0]?.alt).toBe("Portrait");
    expect(await setImages("profile.avatar", undefined, [{ publicId: A, alt: "a" }, { publicId: "portfolio/profile/zzzzzz123456", alt: "b" }], lookup())).toMatchObject({ ok: false });
    expect(await setImages("profile.avatar", undefined, [], lookup())).toMatchObject({ ok: true, removed: [A] });
    expect(await getImages("profile.avatar")).toEqual([]);
  });

  it("settings OG image needs no alt text and survives a seo text edit", async () => {
    await seedDatabase(t.db);
    const O = "portfolio/site/abcDEF123456";
    expect(await setImages("settings.og", undefined, [{ publicId: O, alt: "" }], lookup())).toMatchObject({ ok: true });
    await admin.saveSettings({ seo: { siteTitle: "New title", description: "d" } });
    expect((await collectionsFor(t.db).settings.findOne({ _id: "settings" }))?.seo.ogImagePublicId).toBe(O);
  });
});
