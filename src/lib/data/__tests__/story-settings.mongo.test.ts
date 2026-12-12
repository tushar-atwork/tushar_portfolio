import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { closeMongoClient } from "../../db/client.ts";
import { collectionsFor } from "../../db/collections.ts";
import { buildSettings } from "../../db/seed.ts";
import { openTestDb, testMongoUri, type TestDb } from "../../../test/mongo.ts";
import { getSettings, saveSettings } from "../admin.ts";
import { getPublicSettings } from "../public.ts";

let t: TestDb;

beforeAll(async () => {
  t = await openTestDb("story_settings");
  vi.stubEnv("MONGODB_URI", testMongoUri());
  vi.stubEnv("MONGODB_DB", t.db.databaseName);
  const { _id, ...settings } = buildSettings(new Date());
  await collectionsFor(t.db).settings.insertOne({ _id, ...settings });
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await closeMongoClient();
  await t.cleanup();
});

describe("Settings.story", () => {
  it("is absent on existing settings and everything else still reads", async () => {
    expect((await getPublicSettings())?.story).toBeUndefined();
    expect((await getSettings())?.story).toEqual({});
  });

  it("is saved through the admin data layer, published publicly, and audited by name only", async () => {
    const story = { siteTitle: "A day", chapters: { prep: { title: "Evening" } } };
    expect(await saveSettings({ story })).toMatchObject({ ok: true });
    const shown = await getPublicSettings();
    expect(shown?.story).toEqual(story);
    expect(shown).not.toHaveProperty("chat");
    const audit = await collectionsFor(t.db).auditLogs.findOne({ action: "settings_change" });
    expect(audit?.changedFields).toEqual(["story"]);
    expect(JSON.stringify(audit)).not.toContain("Evening");
  });

  it("rejects unknown fields without writing", async () => {
    expect(await saveSettings({ story: { script: "x" } })).toMatchObject({ ok: false, code: "validation" });
    expect((await getPublicSettings())?.story?.siteTitle).toBe("A day");
  });
});
