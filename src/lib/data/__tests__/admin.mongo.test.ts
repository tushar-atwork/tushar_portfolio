import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { closeMongoClient } from "../../db/client";
import { collectionsFor } from "../../db/collections";
import { ensureIndexes } from "../../db/indexes";
import { seedDatabase } from "../../db/seed";
import { openTestDb, testMongoUri, type TestDb } from "../../../test/mongo";
import * as admin from "../admin";
import * as publicData from "../public";

let t: TestDb;
beforeAll(async () => {
  t = await openTestDb("admin");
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
  await Promise.all([c.projects.deleteMany({}), c.aiNotes.deleteMany({}), c.skills.deleteMany({}), c.auditLogs.deleteMany({}),
    c.profile.deleteMany({}), c.settings.deleteMany({})]);
});
afterEach(() => vi.unstubAllEnvs());

const project = (slug = "alpha", extra: Record<string, unknown> = {}) => ({
  slug, title: `Title ${slug}`, summary: "summary", problem: "", solution: "", myContribution: "",
  technologies: ["ts"], features: [], architectureOverview: "", featured: false, order: 1, ...extra,
});
const mk = async (slug = "alpha") => {
  const r = await admin.createContent("projects", project(slug));
  if (!r.ok) throw new Error("create failed");
  return r.id;
};

describe("content lifecycle", () => {
  it("creates DRAFTS only and never accepts status from the body", async () => {
    const bad = await admin.createContent("projects", { ...project(), status: "published" });
    expect(bad).toMatchObject({ ok: false, code: "validation" });
    const id = await mk();
    expect((await admin.getContent("projects", id))?.status).toBe("draft");
    expect(await publicData.listPublishedProjects({}, t.db)).toMatchObject({ items: [] });
  });

  it("duplicate slug gives conflict, not a crash", async () => {
    await mk("same");
    expect(await admin.createContent("projects", project("same"))).toMatchObject({ ok: false, code: "conflict" });
    const other = await mk("other");
    expect(await admin.updateContent("projects", other, { slug: "same" })).toMatchObject({ ok: false, code: "conflict" });
  });

  it("publish makes it public; unpublish hides it again; private fields never leak", async () => {
    const id = await mk("live");
    await admin.updateContent("projects", id, { adminNotes: "PRIVATE_NOTE" });
    expect(await admin.setContentStatus("projects", id, "published")).toMatchObject({ ok: true });
    const pub = await publicData.getPublishedProjectBySlug("live", t.db);
    expect(pub?.title).toBe("Title live");
    expect(JSON.stringify(pub)).not.toContain("PRIVATE_NOTE");
    expect((await admin.getContent("projects", id))?.publishedAt).not.toBeNull();

    expect(await admin.setContentStatus("projects", id, "draft")).toMatchObject({ ok: true });
    expect(await publicData.getPublishedProjectBySlug("live", t.db)).toBeNull();
    expect((await admin.getContent("projects", id))?.publishedAt).toBeNull();
  });

  it("refuses to publish a record that fails full validation", async () => {
    const id = await mk("broken");
    await collectionsFor(t.db).projects.updateOne({ slug: "broken" }, { $set: { title: "" } });
    expect(await admin.setContentStatus("projects", id, "published")).toMatchObject({ ok: false, code: "validation" });
    expect(await publicData.getPublishedProjectBySlug("broken", t.db)).toBeNull();
  });

  it("updates are partial: untouched fields and image fields survive", async () => {
    const id = await mk("keep");
    await collectionsFor(t.db).projects.updateOne({ slug: "keep" }, { $set: { screenshots: [{ publicId: "p/1", alt: "a" }] } });
    await admin.updateContent("projects", id, { title: "Renamed", liveUrl: "https://x.test" });
    const doc = await collectionsFor(t.db).projects.findOne({ slug: "keep" });
    expect(doc?.title).toBe("Renamed");
    expect(doc?.summary).toBe("summary");
    expect(doc?.screenshots).toHaveLength(1);
    await admin.updateContent("projects", id, { liveUrl: "" });
    expect((await collectionsFor(t.db).projects.findOne({ slug: "keep" }))?.liveUrl).toBeUndefined();
  });

  it("only drafts can be deleted", async () => {
    const id = await mk("gone");
    await admin.setContentStatus("projects", id, "published");
    expect(await admin.deleteContent("projects", id)).toMatchObject({ ok: false, code: "must_unpublish" });
    await admin.setContentStatus("projects", id, "draft");
    expect(await admin.deleteContent("projects", id)).toMatchObject({ ok: true });
    expect(await admin.getContent("projects", id)).toBeNull();
  });

  it("rejects malformed and unknown ids", async () => {
    expect(await admin.updateContent("projects", "not-an-id", {})).toMatchObject({ code: "invalid_id" });
    expect(await admin.updateContent("projects", "0".repeat(24), {})).toMatchObject({ code: "not_found" });
    expect(await admin.getContent("projects", "$ne")).toBeNull();
  });

  it("AI notes: public chat needs published AND approved", async () => {
    const r = await admin.createContent("notes", { title: "n", content: "c", tags: [], approvedForPublicChat: false });
    if (!r.ok) throw new Error("x");
    await admin.setContentStatus("notes", r.id, "published");
    expect(await publicData.listApprovedAiNotes({}, t.db)).toHaveLength(0);
    await admin.updateContent("notes", r.id, { approvedForPublicChat: true });
    expect(await publicData.listApprovedAiNotes({}, t.db)).toHaveLength(1);
    await admin.setContentStatus("notes", r.id, "draft");
    expect(await publicData.listApprovedAiNotes({}, t.db)).toHaveLength(0);
  });
});

describe("list, search, pagination", () => {
  it("filters by status, escapes regex input and paginates with a clamped size", async () => {
    for (let i = 0; i < 5; i++) await mk(`item-${i}`);
    const published = await admin.listContent("projects");
    await admin.setContentStatus("projects", published.items[0]!.id, "published");

    expect((await admin.listContent("projects", { status: "published" })).total).toBe(1);
    expect((await admin.listContent("projects", { status: "draft" })).total).toBe(4);
    expect((await admin.listContent("projects", { search: "item-3" })).total).toBe(1);
    expect((await admin.listContent("projects", { search: ".*" })).total).toBe(0); // literal, not a regex
    const page = await admin.listContent("projects", { pageSize: 2, page: 3 });
    expect(page).toMatchObject({ page: 3, pageSize: 2, hasMore: false });
    expect(page.items).toHaveLength(1);
    expect((await admin.listContent("projects", { pageSize: 9999 })).pageSize).toBe(admin.ADMIN_MAX_PAGE_SIZE);
  });
});

describe("profile and settings", () => {
  it("profile is created as a draft, edited, then published", async () => {
    const body = { name: "T", headline: "H", identity: "I", bio: "", socialLinks: [] };
    expect(await admin.saveProfile(body)).toMatchObject({ ok: true, created: true });
    expect((await admin.getProfile())?.status).toBe("draft");
    expect(await publicData.getPublishedProfile(t.db)).toBeNull();
    expect(await admin.saveProfile({ headline: "H2" })).toMatchObject({ ok: true, created: false });
    expect(await admin.setProfileStatus("published")).toMatchObject({ ok: true });
    expect((await publicData.getPublishedProfile(t.db))?.headline).toBe("H2");
  });

  it("settings need seeding, validate, and keep untouched sections", async () => {
    expect(await admin.saveSettings({ defaultTheme: "dark" })).toMatchObject({ ok: false, code: "not_seeded" });
    await seedDatabase(t.db);
    expect(await admin.saveSettings({ defaultTheme: "neon" })).toMatchObject({ ok: false, code: "validation" });
    expect(await admin.saveSettings({ defaultTheme: "dark" })).toMatchObject({ ok: true });
    const s = await admin.getSettings();
    expect(s?.defaultTheme).toBe("dark");
    expect((s?.scene as { nodes: unknown[] }).nodes.length).toBe(6);
  });
});

describe("audit trail", () => {
  it("records actions with field NAMES only, never values", async () => {
    const id = await mk("audited");
    await admin.updateContent("projects", id, { adminNotes: "SECRET_VALUE_123", title: "New" });
    await admin.setContentStatus("projects", id, "published");
    const log = await admin.listAuditLogs();
    expect(log.items.map((e) => e.action)).toEqual(expect.arrayContaining(["create", "update", "publish"]));
    const serialized = JSON.stringify(log);
    expect(serialized).not.toContain("SECRET_VALUE_123");
    expect(log.items.find((e) => e.action === "update")?.changedFields).toEqual(expect.arrayContaining(["adminNotes", "title"]));
  });

  it("dashboard counts reflect status", async () => {
    const id = await mk("c1");
    await mk("c2");
    await admin.setContentStatus("projects", id, "published");
    expect((await admin.getContentCounts()).projects).toEqual({ draft: 1, published: 1 });
  });
});
