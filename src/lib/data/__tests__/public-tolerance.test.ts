import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { collectionsFor } from "../../db/collections";
import { ensureIndexes } from "../../db/indexes";
import { setMonitoringSink } from "../../monitoring";
import * as publicData from "../public";
import { openTestDb, type TestDb } from "../../../test/mongo";

/** One malformed stored record must never take the public site down, and must never leak. */
let t: TestDb;
const now = new Date();
const base = { adminNotes: "SECRET_X", createdAt: now, updatedAt: now, status: "published", publishedAt: now };
const reports: unknown[] = [];

beforeAll(async () => {
  t = await openTestDb("tolerance");
  await ensureIndexes(t.db);
  setMonitoringSink({ captureException: (_e, ctx) => { reports.push(ctx); } });
  const c = collectionsFor(t.db);
  await c.profile.insertOne({
    _id: "profile", name: "N", headline: "H", identity: "I", bio: "b",
    socialLinks: [{ label: "ok", url: "https://ok.test" }, { label: "bad", url: "javascript:alert(1)" }, { label: "data", url: "data:text/html,x" }],
    ...base,
  } as never);
  await c.projects.insertMany([
    { slug: "good", title: "Good", summary: "s", problem: "", solution: "", myContribution: "", technologies: [], features: [], architectureOverview: "", screenshots: [], featured: false, order: 1, seo: {}, liveUrl: "javascript:alert(1)", githubUrl: "https://gh.test/x", ...base },
    { slug: "broken", title: "", summary: "s", problem: "", solution: "", myContribution: "", technologies: [], features: [], architectureOverview: "", screenshots: [], featured: false, order: 2, seo: {}, ...base },
  ] as never);
  await c.skills.insertMany([
    { name: "Fine", category: "c", order: 1, ...base },
    { name: "", category: "c", order: 2, ...base },
  ] as never);
});
afterAll(async () => t.cleanup());

describe("public data tolerance", () => {
  it("strips only bad social links and keeps the rest of the profile", async () => {
    const p = await publicData.getPublishedProfile(t.db);
    expect(p?.name).toBe("N");
    expect(p?.socialLinks).toEqual([{ label: "ok", url: "https://ok.test" }]);
    expect(JSON.stringify(p)).not.toContain("SECRET_X");
  });

  it("strips only a bad project URL, keeps the project", async () => {
    const p = await publicData.getPublishedProjectBySlug("good", t.db);
    expect(p?.liveUrl).toBeUndefined();
    expect(p?.githubUrl).toBe("https://gh.test/x");
  });

  it("drops invalid records from lists and single reads, and reports field paths only", async () => {
    const list = await publicData.listPublishedProjects({}, t.db);
    expect(list.items.map((i) => i.slug)).toEqual(["good"]);
    expect(await publicData.getPublishedProjectBySlug("broken", t.db)).toBeNull();
    expect((await publicData.listPublishedSkills(t.db)).map((s) => s.name)).toEqual(["Fine"]);
    expect(reports.length).toBeGreaterThan(0);
    expect(JSON.stringify(reports)).not.toContain("SECRET_X");
    vi.restoreAllMocks();
  });
});
