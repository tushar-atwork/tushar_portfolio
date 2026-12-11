import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { collectionsFor } from "../../db/collections";
import { ensureIndexes } from "../../db/indexes";
import * as publicData from "../public";
import { openTestDb, type TestDb } from "../../../test/mongo";

/**
 * Leakage tests: the database is filled with published records carrying PRIVATE
 * sentinel values, plus drafts, unapproved notes and records from private
 * collections. Every public function is called and its serialized output is
 * searched for anything that must never be public.
 */
const SECRET = "PRIVATE_SENTINEL_9f2c";
const DRAFT = "DRAFT_SENTINEL_77ab";
const now = new Date();
const img = { publicId: "p/x", alt: "alt" };

let t: TestDb;

const privateContent = (extra: Record<string, unknown>) => ({
  adminNotes: `${SECRET} admin note`,
  createdAt: now,
  updatedAt: now,
  ...extra,
});

beforeAll(async () => {
  t = await openTestDb("leak");
  await ensureIndexes(t.db);
  const c = collectionsFor(t.db);

  const project = (slug: string, status: "draft" | "published", extra = {}) =>
    privateContent({
      slug, title: `${status === "draft" ? DRAFT : "Pub"} ${slug}`, summary: "s", problem: "p", solution: "so",
      myContribution: "c", technologies: ["ts"], features: ["f"], architectureOverview: "a", screenshots: [img],
      featured: false, order: 1, seo: {}, status, publishedAt: status === "published" ? now : null, ...extra,
    });
  await c.projects.insertMany([
    project("live-one", "published", { featured: true }),
    project("live-two", "published"),
    project("hidden-draft", "draft"),
  ] as never);

  const exp = (slug: string, status: "draft" | "published") =>
    privateContent({
      slug, title: `${status === "draft" ? DRAFT : "Lab"} ${slug}`, summary: "s", description: "d", technologies: [],
      media: [], featured: false, order: 1, seo: {}, status, publishedAt: status === "published" ? now : null,
    });
  await c.aiExperiments.insertMany([exp("lab-live", "published"), exp("lab-draft", "draft")] as never);

  await c.skills.insertMany([
    privateContent({ name: "TypeScript", category: "Lang", order: 1, status: "published", publishedAt: now }),
    privateContent({ name: `${DRAFT} skill`, category: "Lang", order: 2, status: "draft", publishedAt: null }),
  ] as never);
  await c.experience.insertMany([
    privateContent({ role: "Dev", organization: "Acme", startDate: "2020-01", current: true, summary: "s", highlights: [], order: 1, status: "published", publishedAt: now }),
    privateContent({ role: `${DRAFT} role`, organization: "Secret Co", startDate: "2021-01", current: false, summary: "s", highlights: [], order: 2, status: "draft", publishedAt: null }),
  ] as never);

  await c.profile.insertOne(privateContent({
    _id: "profile", name: "Tushar", headline: "h", identity: "i", bio: "b", socialLinks: [], status: "published", publishedAt: now,
  }) as never);

  await c.settings.insertOne({
    _id: "settings", defaultTheme: "system",
    scene: { nodes: [{ id: "about", label: "About", position: [0, 0, 0], enabled: true }], cameraDistance: 12, cameraFov: 55, starCount: 100 },
    seo: { siteTitle: "T", description: "D" },
    chat: { enabled: true, maxInputChars: 1, maxOutputTokens: 1, historyLimit: 1, perIpPerHour: 1, dailyRequestBudget: 1, dailyTokenBudget: 1 },
    updatedAt: now,
  } as never);

  const note = (title: string, status: "draft" | "published", approved: boolean) =>
    ({ title, content: `rust note content ${title}`, tags: ["rust"], status, approvedForPublicChat: approved, publishedAt: status === "published" ? now : null, adminNotes: `${SECRET} note`, createdAt: now, updatedAt: now });
  await c.aiNotes.insertMany([
    note("Approved note", "published", true),
    note(`${DRAFT} published-unapproved`, "published", false),
    note(`${DRAFT} draft-approved`, "draft", true),
    note(`${DRAFT} draft-unapproved`, "draft", false),
  ]);

  // Private collections: no public accessor may ever reach these.
  await c.adminSessions.insertOne({ jti: `${SECRET}-jti-0000000`, csrfHash: "0".repeat(64), createdAt: now, lastSeenAt: now, expiresAt: new Date(Date.now() + 1e6) });
  await c.auditLogs.insertOne({ action: "create", entityType: "project", summary: `${SECRET} audit`, changedFields: [], createdAt: now });
  await c.contactMessages.insertOne({ name: SECRET, email: "private@example.com", message: `${SECRET} message`, status: "new", confirmJti: `${SECRET}-confirm-0000`, createdAt: now });
  await c.usageCounters.insertOne({ _id: `${SECRET}-counter`, count: 3, expireAt: new Date(Date.now() + 1e6) });
});
afterAll(async () => {
  await t.cleanup();
});

const FORBIDDEN_KEYS = ["adminNotes", "status", "publishedAt", "createdAt", "updatedAt", "approvedForPublicChat", "_id", "chat", "csrfHash", "jti", "confirmJti", "ipHash", "email"];

function assertClean(label: string, value: unknown) {
  const json = JSON.stringify(value);
  expect(json, `${label} leaked a sentinel`).not.toContain(SECRET);
  expect(json, `${label} leaked a draft`).not.toContain(DRAFT);
  expect(json, `${label} leaked private@example.com`).not.toContain("private@example.com");
  const walk = (v: unknown, path: string) => {
    if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${path}[${i}]`));
    else if (v && typeof v === "object") {
      for (const [k, x] of Object.entries(v)) {
        expect(FORBIDDEN_KEYS, `${label}: private key "${k}" at ${path}`).not.toContain(k);
        walk(x, `${path}.${k}`);
      }
    }
  };
  walk(value, label);
}

describe("public data layer: published-only, no private fields", () => {
  it("exports exactly the reviewed set of public functions (new exports need review)", () => {
    const fns = Object.entries(publicData).filter(([, v]) => typeof v === "function").map(([k]) => k).sort();
    expect(fns).toEqual([
      "getPublicSettings", "getPublishedAiExperimentBySlug", "getPublishedProfile", "getPublishedProjectBySlug",
      "listApprovedAiNotes", "listPublishedAiExperimentSlugs", "listPublishedAiExperiments", "listPublishedExperience",
      "listPublishedProjectSlugs", "listPublishedProjects", "listPublishedSkills",
    ]);
  });

  it("projects: only published, list view has no long-form or private fields", async () => {
    const list = await publicData.listPublishedProjects({}, t.db);
    expect(list.items.map((p) => p.slug).sort()).toEqual(["live-one", "live-two"]);
    expect(list.items[0]).not.toHaveProperty("problem");
    assertClean("projects.list", list);
    const featured = await publicData.listPublishedProjects({ featuredOnly: true }, t.db);
    expect(featured.items.map((p) => p.slug)).toEqual(["live-one"]);
    expect(await publicData.listPublishedProjectSlugs(t.db)).toEqual(expect.arrayContaining(["live-one", "live-two"]));
    expect(await publicData.listPublishedProjectSlugs(t.db)).not.toContain("hidden-draft");
  });

  it("project detail: published ok, draft and invalid slugs return null", async () => {
    const live = await publicData.getPublishedProjectBySlug("live-one", t.db);
    expect(live?.problem).toBe("p");
    assertClean("project.detail", live);
    expect(await publicData.getPublishedProjectBySlug("hidden-draft", t.db)).toBeNull();
    expect(await publicData.getPublishedProjectBySlug("nope", t.db)).toBeNull();
    expect(await publicData.getPublishedProjectBySlug('{"$ne":null}', t.db)).toBeNull();
    expect(await publicData.getPublishedProjectBySlug("a".repeat(500), t.db)).toBeNull();
  });

  it("AI Lab: only published experiments", async () => {
    const list = await publicData.listPublishedAiExperiments({}, t.db);
    expect(list.items.map((e) => e.slug)).toEqual(["lab-live"]);
    assertClean("aiLab.list", list);
    assertClean("aiLab.detail", await publicData.getPublishedAiExperimentBySlug("lab-live", t.db));
    expect(await publicData.getPublishedAiExperimentBySlug("lab-draft", t.db)).toBeNull();
    expect(await publicData.listPublishedAiExperimentSlugs(t.db)).toEqual(["lab-live"]);
  });

  it("skills, experience, profile: published only and stripped", async () => {
    const skills = await publicData.listPublishedSkills(t.db);
    expect(skills.map((s) => s.name)).toEqual(["TypeScript"]);
    assertClean("skills", skills);
    const experience = await publicData.listPublishedExperience(t.db);
    expect(experience.map((e) => e.role)).toEqual(["Dev"]);
    assertClean("experience", experience);
    assertClean("profile", await publicData.getPublishedProfile(t.db));
  });

  it("an unpublished profile is not returned", async () => {
    const c = collectionsFor(t.db);
    await c.profile.updateOne({ _id: "profile" }, { $set: { status: "draft" } });
    expect(await publicData.getPublishedProfile(t.db)).toBeNull();
    await c.profile.updateOne({ _id: "profile" }, { $set: { status: "published" } });
  });

  it("settings: public shape only, never the private chat/cost controls", async () => {
    const settings = await publicData.getPublicSettings(t.db);
    expect(settings).toMatchObject({ defaultTheme: "system" });
    assertClean("settings", settings);
  });

  it("AI notes: require BOTH published and approvedForPublicChat", async () => {
    const notes = await publicData.listApprovedAiNotes({}, t.db);
    expect(notes.map((n) => n.title)).toEqual(["Approved note"]);
    assertClean("notes", notes);
    const searched = await publicData.listApprovedAiNotes({ query: "rust" }, t.db);
    expect(searched.map((n) => n.title)).toEqual(["Approved note"]);
    assertClean("notes.search", searched);
    expect(await publicData.listApprovedAiNotes({ query: "SECRET_NOT_PRESENT" }, t.db)).toEqual([]);
  });

  it("caps pagination and limits", async () => {
    const big = await publicData.listPublishedProjects({ page: -5, pageSize: 100000 }, t.db);
    expect(big.page).toBe(1);
    expect(big.pageSize).toBe(publicData.MAX_PAGE_SIZE);
    const one = await publicData.listPublishedProjects({ pageSize: 1 }, t.db);
    expect(one.items).toHaveLength(1);
    expect(one.hasMore).toBe(true);
    const nan = await publicData.listPublishedProjects({ page: Number.NaN, pageSize: Number.NaN }, t.db);
    expect(nan.pageSize).toBe(publicData.DEFAULT_PAGE_SIZE);
  });

  it("no public function can reach sessions, audit logs, contact messages or counters", async () => {
    const everything = [
      await publicData.listPublishedProjects({}, t.db),
      await publicData.listPublishedAiExperiments({}, t.db),
      await publicData.listPublishedSkills(t.db),
      await publicData.listPublishedExperience(t.db),
      await publicData.getPublishedProfile(t.db),
      await publicData.getPublicSettings(t.db),
      await publicData.listApprovedAiNotes({ query: "message audit counter", limit: 10 }, t.db),
    ];
    assertClean("everything", everything);
  });

  it("the defence-in-depth Zod parse strips unexpected fields even if a projection regressed", async () => {
    const { projectPublicSchema } = await import("../../db/schemas");
    const parsed = projectPublicSchema.parse({
      slug: "x", title: "t", summary: "s", problem: "", solution: "", myContribution: "", architectureOverview: "",
      adminNotes: SECRET, status: "draft",
    });
    expect(JSON.stringify(parsed)).not.toContain(SECRET);
    expect(parsed).not.toHaveProperty("status");
  });
});