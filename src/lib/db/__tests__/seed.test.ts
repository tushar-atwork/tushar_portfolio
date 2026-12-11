import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { collectionsFor } from "../collections";
import { ensureIndexes } from "../indexes";
import { assertDraft, buildStarterProject, seedDatabase } from "../seed";
import {
  getPublicSettings, getPublishedProfile, listPublishedAiExperiments, listPublishedProjects,
  listPublishedSkills, listPublishedExperience,
} from "../../data/public";
import { openTestDb, type TestDb } from "../../../test/mongo";

let t: TestDb;
beforeAll(async () => {
  t = await openTestDb("seed");
  await ensureIndexes(t.db);
});
afterAll(async () => {
  await t.cleanup();
});

describe("seed", () => {
  it("creates the four starter projects as unpublished drafts, plus draft profile and settings", async () => {
    const result = await seedDatabase(t.db);
    expect(result).toEqual({ projects: 4, profile: true, settings: true });
    const c = collectionsFor(t.db);
    const projects = await c.projects.find({}).toArray();
    expect(projects).toHaveLength(4);
    for (const p of projects) {
      expect(p.status).toBe("draft");
      expect(p.publishedAt).toBeNull();
    }
    expect((await c.profile.findOne({ _id: "profile" }))?.status).toBe("draft");
    expect((await c.settings.findOne({ _id: "settings" }))?.scene.nodes).toHaveLength(6);
  });

  it("exposes NOTHING publicly after seeding (drafts only)", async () => {
    expect((await listPublishedProjects({}, t.db)).items).toEqual([]);
    expect(await getPublishedProfile(t.db)).toBeNull();
    expect(await listPublishedSkills(t.db)).toEqual([]);
    expect(await listPublishedExperience(t.db)).toEqual([]);
    expect((await listPublishedAiExperiments({}, t.db)).items).toEqual([]);
    // Settings are the only always-public record, and carry no private chat limits.
    const settings = await getPublicSettings(t.db);
    expect(settings).not.toBeNull();
    expect(settings).not.toHaveProperty("chat");
  });

  it("is idempotent and never overwrites admin edits or publication", async () => {
    const c = collectionsFor(t.db);
    await c.projects.updateOne({ slug: "starter-project-1" }, { $set: { title: "Edited by admin", status: "published", publishedAt: new Date() } });
    const again = await seedDatabase(t.db);
    expect(again).toEqual({ projects: 0, profile: false, settings: false });
    const p = await c.projects.findOne({ slug: "starter-project-1" });
    expect(p?.title).toBe("Edited by admin");
    expect(p?.status).toBe("published");
    expect(await c.projects.countDocuments({})).toBe(4);
  });

  it("refuses to seed published content", () => {
    expect(() => assertDraft({ status: "published", publishedAt: null })).toThrow(/unpublished draft/);
    expect(() => assertDraft({ status: "draft", publishedAt: new Date() })).toThrow(/unpublished draft/);
    const built = buildStarterProject({ slug: "starter-project-1", title: "Starter Project 1" }, 0, new Date());
    expect(built.status).toBe("draft");
  });
});