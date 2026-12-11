import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("react", async (orig) => ({ ...(await orig<typeof import("react")>()), cache: <T>(fn: T) => fn }));

import { closeMongoClient } from "@/lib/db/client";
import { collectionsFor } from "@/lib/db/collections";
import { ensureIndexes } from "@/lib/db/indexes";
import { openTestDb, testMongoUri, type TestDb } from "@/test/mongo";
import UniversePage, { metadata } from "../universe/page";

const SECRET = "PRIVATE_SENTINEL_uni_5d1";
const DRAFT = "DRAFT_SENTINEL_uni_8e2";
const now = new Date();
let t: TestDb;

beforeAll(async () => {
  t = await openTestDb("universe");
  await ensureIndexes(t.db);
});
afterAll(async () => {
  await closeMongoClient();
  await t.cleanup();
});
beforeEach(() => {
  vi.stubEnv("MONGODB_URI", testMongoUri());
  vi.stubEnv("MONGODB_DB", t.db.databaseName);
});
afterEach(() => vi.unstubAllEnvs());

const priv = { adminNotes: SECRET, createdAt: now, updatedAt: now };

async function fill(nodeOverrides: object[] = []) {
  const c = collectionsFor(t.db);
  await Promise.all(Object.values(c).map((col) => (col as { deleteMany(f: object): Promise<unknown> }).deleteMany({})));
  await c.profile.insertOne({ _id: "profile", name: "Test Person", headline: "Engineer", identity: "I", bio: "Bio text", socialLinks: [{ label: "Site", url: "https://example.com" }], status: "published", publishedAt: now, ...priv } as never);
  await c.settings.insertOne({
    _id: "settings", defaultTheme: "system", scene: { nodes: nodeOverrides.length ? nodeOverrides : [{ id: "work", label: "My Work", position: [0, 0, 0], enabled: true }], cameraDistance: 12, cameraFov: 55, starCount: 100 },
    seo: { siteTitle: "T", description: "D" }, chat: { enabled: true, maxInputChars: 500, maxOutputTokens: 600, historyLimit: 8, perIpPerHour: 20, dailyRequestBudget: 500, dailyTokenBudget: 1000 }, updatedAt: now,
  } as never);
  await c.projects.insertMany([
    { slug: "p1", title: "Published P", summary: "s", problem: "", solution: "", myContribution: "", technologies: [], features: [], architectureOverview: "", screenshots: [], featured: false, order: 1, seo: {}, status: "published", publishedAt: now, ...priv },
    { slug: "p2", title: `${DRAFT} P`, summary: "s", problem: "", solution: "", myContribution: "", technologies: [], features: [], architectureOverview: "", screenshots: [], featured: false, order: 2, seo: {}, status: "draft", publishedAt: null, ...priv },
  ] as never);
}

const render = async () => renderToStaticMarkup((await UniversePage()) as never);

describe("/universe page (server render, before any 3D code loads)", () => {
  it("renders the hero, an accessible section nav and the same published content as the 2D site", async () => {
    await fill();
    const out = await render();
    expect(out).toContain("Test Person");
    expect(out.match(/<h1[ >]/g)).toHaveLength(1);
    expect(out).toContain('aria-label="Universe sections"');
    expect(out).toContain("Published P");
    expect(out).toContain('href="/"'); // way back to the classic site
    expect(out).not.toContain(DRAFT);
    expect(out).not.toContain(SECRET);
    // Panels start hidden; the page works without JavaScript as a normal document.
    expect(out).toMatch(/id="panel-work"[^>]*hidden/);
  });

  it("only offers nodes that are enabled in Settings and have content", async () => {
    await fill([{ id: "work", label: "My Work", position: [0, 0, 0], enabled: true }, { id: "about", label: "About", position: [1, 1, 1], enabled: false }]);
    const out = await render();
    expect(out).toContain("My Work");
    expect(out).not.toContain('id="panel-about"'); // disabled in Settings
    expect(out).not.toContain('id="panel-skills"'); // nothing published
  });

  it("with nothing published it renders a safe placeholder", async () => {
    const c = collectionsFor(t.db);
    await Promise.all(Object.values(c).map((col) => (col as { deleteMany(f: object): Promise<unknown> }).deleteMany({})));
    await c.projects.insertOne({ slug: "d", title: DRAFT, summary: "s", problem: "", solution: "", myContribution: "", technologies: [], features: [], architectureOverview: "", screenshots: [], featured: false, order: 1, seo: {}, status: "draft", publishedAt: null, ...priv } as never);
    const out = await render();
    expect(out).toContain("Portfolio coming soon.");
    expect(out).not.toContain("panel-");
    expect(out).not.toContain(DRAFT);
  });

  it("is not indexed, and canonical points at the classic site", () => {
    expect(metadata.robots).toMatchObject({ index: false });
    expect(metadata.alternates?.canonical).toBe("/");
  });
});
