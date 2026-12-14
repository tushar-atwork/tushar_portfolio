// next/font only works inside the Next compiler.
vi.mock("@/lib/site/fonts", () => ({ displayFont: { variable: "font-display" }, bodyFont: { variable: "font-body" } }));
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// React's per-request cache() exists only in the server build of React.
vi.mock("react", async (orig) => ({ ...(await orig<typeof import("react")>()), cache: <T>(fn: T) => fn }));

import { closeMongoClient } from "@/lib/db/client";
import { collectionsFor } from "@/lib/db/collections";
import { ensureIndexes } from "@/lib/db/indexes";
import { openTestDb, testMongoUri, type TestDb } from "@/test/mongo";
import sitemap from "@/app/sitemap";
import SiteLayout, { generateMetadata as layoutMetadata } from "../layout";
import HomePage from "../page";
import ProjectsPage from "../projects/page";
import ProjectPage, { generateMetadata as projectMetadata, generateStaticParams as projectParams } from "../projects/[slug]/page";
import AiExperimentPage, { generateStaticParams as aiParams } from "../ai-lab/[slug]/page";

const SECRET = "PRIVATE_SENTINEL_site_91c";
const DRAFT = "DRAFT_SENTINEL_site_42";
const ADMIN_PATH = "studio-sitetest99";
const now = new Date();
const img = { publicId: "portfolio/projects/abcDEF123456", alt: "Home screen", width: 800, height: 600 };
let t: TestDb;

beforeAll(async () => {
  t = await openTestDb("site");
  await ensureIndexes(t.db);
});
afterAll(async () => {
  await closeMongoClient();
  await t.cleanup();
});
beforeEach(() => {
  vi.stubEnv("MONGODB_URI", testMongoUri());
  vi.stubEnv("MONGODB_DB", t.db.databaseName);
  vi.stubEnv("ADMIN_PATH", ADMIN_PATH);
  vi.stubEnv("CLOUDINARY_CLOUD_NAME", "democloud");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://site.test");
});
afterEach(() => vi.unstubAllEnvs());

const priv = { adminNotes: SECRET, createdAt: now, updatedAt: now };
const project = (slug: string, status: "draft" | "published", extra = {}) => ({
  slug, title: status === "draft" ? `${DRAFT} ${slug}` : `Project ${slug}`, summary: `Summary of ${slug}`, problem: "The problem text",
  solution: "The solution text", myContribution: "I built it", technologies: ["TypeScript"], features: ["Fast"],
  architectureOverview: "", screenshots: [img], featured: false, order: 1, seo: {}, status, publishedAt: status === "published" ? now : null, ...priv, ...extra,
});

async function fill() {
  const c = collectionsFor(t.db);
  await Promise.all(Object.values(c).map((col) => (col as { deleteMany(f: object): Promise<unknown> }).deleteMany({})));
  await c.profile.insertOne({
    _id: "profile", name: "Test Person", headline: "Engineer of things", identity: "Builder", bio: "Bio paragraph.", location: "Earth",
    socialLinks: [{ label: "Site", url: "https://example.com" }, { label: "Evil", url: "javascript:alert(1)" }],
    avatar: { publicId: "portfolio/profile/avatarAVATAR1", alt: "Portrait" }, status: "published", publishedAt: now, ...priv,
  } as never);
  await c.settings.insertOne({
    _id: "settings", defaultTheme: "dark", scene: { nodes: [{ id: "work", label: "My Work", position: [0, 0, 0], enabled: true }], cameraDistance: 12, cameraFov: 55, starCount: 10 },
    seo: { siteTitle: "Test Site", description: "A test site." }, chat: { enabled: true, maxInputChars: 500, maxOutputTokens: 600, historyLimit: 8, perIpPerHour: 20, dailyRequestBudget: 500, dailyTokenBudget: 1000 }, updatedAt: now,
  } as never);
  await c.projects.insertMany([project("live-one", "published"), project("draft-one", "draft")] as never);
  await c.skills.insertMany([
    { name: "React", category: "Frontend", level: 4, order: 1, status: "published", publishedAt: now, ...priv },
    { name: `${DRAFT} skill`, category: "Frontend", order: 2, status: "draft", publishedAt: null, ...priv },
  ] as never);
  await c.experience.insertOne({ role: "Developer", organization: "Acme", startDate: "2022-05", current: true, summary: "Did things", highlights: ["Shipped"], order: 1, status: "published", publishedAt: now, ...priv } as never);
  await c.aiExperiments.insertMany([
    { slug: "agent-one", title: "Agent One", summary: "An agent", description: "Agent description", technologies: [], media: [], featured: false, order: 1, seo: {}, status: "published", publishedAt: now, ...priv },
    { slug: "agent-draft", title: `${DRAFT} agent`, summary: "x", description: "", technologies: [], media: [], featured: false, order: 2, seo: {}, status: "draft", publishedAt: null, ...priv },
  ] as never);
}

const html = async (node: Promise<React.ReactNode> | React.ReactNode) => renderToStaticMarkup(await node as never);

describe("public site", () => {
  beforeEach(fill);

  it("renders published content and nothing private", async () => {
    const out = await html(await HomePage());
    for (const expected of ["Test Person", "Engineer of things", "Bio paragraph.", "My Work", "Project live-one", "React", "Developer", "Acme", "Agent One", "Frontend"]) {
      expect(out).toContain(expected);
    }
    expect(out).not.toContain(DRAFT);
    expect(out).not.toContain(SECRET);
    expect(out).not.toContain("draft-one");
    expect(out).not.toContain(ADMIN_PATH);
  });

  it("is accessible by structure: one h1, labelled sections, alt text, safe links, no script URLs", async () => {
    const out = await html(await HomePage());
    expect(out.match(/<h1[ >]/g)).toHaveLength(1);
    for (const id of ["about", "work", "skills", "experience", "ai-lab", "contact"]) expect(out).toContain(`id="${id}"`);
    expect(out).toContain('aria-labelledby="work-h"');
    expect(out).not.toMatch(/<img(?![^>]*\balt=)/);
    expect(out).not.toMatch(/javascript:/i);
    expect(out).toContain('href="https://example.com/"');
    expect(out).toContain('rel="noopener noreferrer"');
    expect(out).toContain('<img src="https://res.cloudinary.com/democloud/image/upload/f_auto,q_auto,w_960,c_limit/portfolio/projects/abcDEF123456"');
    expect(out).toContain('loading="lazy"');
  });

  it("story: CMS text overrides the defaults, is escaped, and every project is in the HTML", async () => {
    await collectionsFor(t.db).settings.updateOne({ _id: "settings" }, { $set: { story: {
      siteTitle: "My <b>Day</b>", closingLine: "Bye now.", prepActivities: ["Mock interviews"], chapters: { break: { caption: "Sandwich time." } },
    } } });
    const out = await html(await HomePage());
    for (const expected of ["My &lt;b&gt;Day&lt;/b&gt;", "Bye now.", "Mock interviews", "Sandwich time.", "Placement preparation", "Summary of live-one", "Fast", "Based in Earth"]) {
      expect(out).toContain(expected);
    }
    expect(out).not.toContain("Coding practice");
    for (const id of ["wake", "about", "skills", "experience", "break", "ai-lab", "prep", "work", "contact"]) expect(out).toContain(`<section id="${id}"`);
  });

  it("the hero image is eager and the JSON-LD cannot break out of its script tag", async () => {
    await collectionsFor(t.db).profile.updateOne({ _id: "profile" }, { $set: { name: "A</script><b>x" } });
    const out = await html(await HomePage());
    expect(out).toContain('fetchPriority="high"');
    const ld = out.match(/<script type="application\/ld\+json">(.*?)<\/script>/s);
    expect(ld).toBeTruthy();
    expect(ld![1]).not.toContain("</script>");
    expect(JSON.parse(ld![1]!).name).toBe("A</script><b>x");
  });

  it("layout: landmarks, nav built from published sections, one fixed look", async () => {
    const out = await html(await SiteLayout({ children: createElement("p", null, "child") }));
    expect(out).toContain("<header");
    expect(out.match(/<main/g)).toHaveLength(1);
    expect(out).toContain("<footer");
    expect(out).toContain('aria-label="Primary"');
    expect(out).toContain('href="/#work"');
    expect(out).toContain("My Work");
    expect(out).toContain('class="neon ');
    const meta = await layoutMetadata();
    expect(meta.description).toBe("A test site.");
  });

  it("project pages: only published slugs are prebuilt; drafts are 404", async () => {
    expect(await projectParams()).toEqual([{ slug: "live-one" }]);
    expect(await aiParams()).toEqual([{ slug: "agent-one" }]);
    const out = await html(await ProjectPage({ params: Promise.resolve({ slug: "live-one" }) }));
    expect(out).toContain("The problem text");
    expect(out).toContain("Home screen");
    expect(out).not.toContain(SECRET);
    await expect(ProjectPage({ params: Promise.resolve({ slug: "draft-one" }) })).rejects.toMatchObject({ digest: expect.stringContaining("404") });
    await expect(AiExperimentPage({ params: Promise.resolve({ slug: "agent-draft" }) })).rejects.toMatchObject({ digest: expect.stringContaining("404") });
    await expect(ProjectPage({ params: Promise.resolve({ slug: "../etc" }) })).rejects.toMatchObject({ digest: expect.stringContaining("404") });
  });

  it("metadata: canonical, no draft leakage, noindex for unknown", async () => {
    const m = await projectMetadata({ params: Promise.resolve({ slug: "live-one" }) });
    expect(m.alternates?.canonical).toBe("/projects/live-one");
    expect(JSON.stringify(m)).not.toContain(SECRET);
    expect(await projectMetadata({ params: Promise.resolve({ slug: "draft-one" }) })).toMatchObject({ robots: { index: false } });
  });

  it("projects index lists published only", async () => {
    const out = await html(await ProjectsPage());
    expect(out).toContain("Project live-one");
    expect(out).not.toContain(DRAFT);
  });

  it("sitemap lists published URLs only", async () => {
    const urls = (await sitemap()).map((e) => e.url);
    expect(urls).toEqual(expect.arrayContaining(["https://site.test", "https://site.test/projects/live-one", "https://site.test/ai-lab/agent-one"]));
    expect(urls.join(" ")).not.toMatch(/draft/);
    expect(urls.join(" ")).not.toContain(ADMIN_PATH);
  });
});

describe("public site with nothing published", () => {
  it("renders a safe placeholder: no sections, no errors, no private data", async () => {
    const c = collectionsFor(t.db);
    await Promise.all(Object.values(c).map((col) => (col as { deleteMany(f: object): Promise<unknown> }).deleteMany({})));
    await c.projects.insertOne(project("only-draft", "draft") as never);
    const out = await html(await HomePage());
    expect(out).toContain("Portfolio coming soon.");
    expect(out).not.toContain('id="work"');
    expect(out).not.toContain(DRAFT);
    const layout = await html(await SiteLayout({ children: null }));
    expect(layout).toContain("Tushar");
    expect((await sitemap()).length).toBe(1);
  });
});
