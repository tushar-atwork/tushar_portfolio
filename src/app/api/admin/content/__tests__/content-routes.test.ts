import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...a: unknown[]) => revalidatePath(...a) }));

import { createSession } from "@/lib/auth/session";
import { serializeSessionCookie } from "@/lib/auth/request-guards";
import { closeMongoClient } from "@/lib/db/client";
import { collectionsFor } from "@/lib/db/collections";
import { ensureIndexes } from "@/lib/db/indexes";
import { seedDatabase } from "@/lib/db/seed";
import { openTestDb, testMongoUri, type TestDb } from "@/test/mongo";
import { POST as createRoute } from "../[entity]/route";
import { DELETE as deleteRoute, PATCH as patchRoute } from "../[entity]/[id]/route";
import { POST as statusRoute } from "../[entity]/[id]/status/route";
import { PUT as profileRoute } from "../profile/route";
import { POST as profileStatusRoute } from "../profile/status/route";
import { PUT as settingsRoute } from "../settings/route";

const HOST = "site.test";
let t: TestDb;
let cookie: string;
let csrf: string;

beforeAll(async () => {
  t = await openTestDb("contentroutes");
  await ensureIndexes(t.db);
});
afterAll(async () => {
  await closeMongoClient();
  await t.cleanup();
});
beforeEach(async () => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("MONGODB_URI", testMongoUri());
  vi.stubEnv("MONGODB_DB", t.db.databaseName);
  vi.stubEnv("SESSION_SECRET", "s".repeat(48));
  revalidatePath.mockClear();
  const c = collectionsFor(t.db);
  await Promise.all([c.projects.deleteMany({}), c.profile.deleteMany({}), c.settings.deleteMany({}), c.adminSessions.deleteMany({})]);
  const s = await createSession({});
  cookie = serializeSessionCookie(s.token).split(";")[0]!;
  csrf = s.csrfToken;
});
afterEach(() => vi.unstubAllEnvs());

type Opts = { method?: string; body?: unknown; raw?: string; auth?: boolean; csrf?: string | null; origin?: string | null };
function req(path: string, o: Opts = {}) {
  const headers: Record<string, string> = { host: HOST, "content-type": "application/json" };
  if (o.auth !== false) headers.cookie = cookie;
  if (o.csrf !== null && o.auth !== false) headers["x-csrf-token"] = o.csrf ?? csrf;
  if (o.origin !== null) headers.origin = o.origin ?? `https://${HOST}`;
  return new Request(`https://${HOST}${path}`, {
    method: o.method ?? "POST",
    headers,
    body: o.raw ?? (o.body === undefined ? undefined : JSON.stringify(o.body)),
  });
}
const ctx = (entity: string, id?: string) => ({ params: Promise.resolve({ entity, ...(id ? { id } : {}) }) }) as never;
const project = (slug = "alpha") => ({
  slug, title: "T", summary: "s", problem: "", solution: "", myContribution: "", technologies: [], features: [],
  architectureOverview: "", featured: false, order: 0,
});
async function create(slug = "alpha") {
  const res = await createRoute(req("/api/admin/content/projects", { body: project(slug) }), ctx("projects"));
  expect(res.status).toBe(201);
  return ((await res.json()) as { id: string }).id;
}

describe("authentication, Origin and CSRF on every handler", () => {
  const cases: Array<[string, (o: Opts) => Promise<Response>]> = [
    ["create", (o) => createRoute(req("/x", { body: project(), ...o }), ctx("projects"))],
    ["update", (o) => patchRoute(req("/x", { method: "PATCH", body: { title: "x" }, ...o }), ctx("projects", "0".repeat(24)))],
    ["delete", (o) => deleteRoute(req("/x", { method: "DELETE", ...o }), ctx("projects", "0".repeat(24)))],
    ["status", (o) => statusRoute(req("/x", { body: { status: "published" }, ...o }), ctx("projects", "0".repeat(24)))],
    ["profile", (o) => profileRoute(req("/x", { method: "PUT", body: {}, ...o }))],
    ["profile status", (o) => profileStatusRoute(req("/x", { body: { status: "published" }, ...o }))],
    ["settings", (o) => settingsRoute(req("/x", { method: "PUT", body: { defaultTheme: "dark" }, ...o }))],
  ];
  it.each(cases)("%s: 401 without a session, 403 for a foreign Origin, 403 without or with a wrong CSRF token", async (_n, call) => {
    expect((await call({ auth: false })).status).toBe(401);
    expect((await call({ origin: "https://evil.test" })).status).toBe(403);
    expect((await call({ origin: null })).status).toBe(403);
    expect((await call({ csrf: null })).status).toBe(403);
    expect((await call({ csrf: "wrong" })).status).toBe(403);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("a revoked or forged session cookie is rejected", async () => {
    expect((await createRoute(req("/x", { body: project() }).clone(), ctx("projects"))).status).toBe(201);
    await collectionsFor(t.db).adminSessions.deleteMany({});
    expect((await createRoute(req("/x", { body: project("beta") }), ctx("projects"))).status).toBe(401);
  });
});

describe("content API", () => {
  it("creates a draft, revalidates, and never accepts status", async () => {
    const id = await create();
    expect((await collectionsFor(t.db).projects.findOne({ slug: "alpha" }))?.status).toBe("draft");
    expect(revalidatePath).toHaveBeenCalledWith("/projects");
    const bad = await createRoute(req("/x", { body: { ...project("b"), status: "published" } }), ctx("projects"));
    expect(bad.status).toBe(422);
    expect(id).toMatch(/^[0-9a-f]{24}$/);
  });

  it("validation errors give 422 with issues; bad JSON 400; oversize 413; unknown entity 404", async () => {
    const r = await createRoute(req("/x", { body: { ...project(), liveUrl: "javascript:alert(1)" } }), ctx("projects"));
    expect(r.status).toBe(422);
    expect(((await r.json()) as { issues: unknown[] }).issues.length).toBeGreaterThan(0);
    expect((await createRoute(req("/x", { raw: "{nope" }), ctx("projects"))).status).toBe(400);
    expect((await createRoute(req("/x", { raw: JSON.stringify({ pad: "x".repeat(200_000) }) }), ctx("projects"))).status).toBe(413);
    expect((await createRoute(req("/x", { body: project() }), ctx("users"))).status).toBe(404);
  });

  it("duplicate slug is 409", async () => {
    await create("dup");
    const r = await createRoute(req("/x", { body: project("dup") }), ctx("projects"));
    expect(r.status).toBe(409);
  });

  it("update, publish, refuse delete while published, unpublish, delete", async () => {
    const id = await create();
    expect((await patchRoute(req("/x", { method: "PATCH", body: { title: "New" } }), ctx("projects", id))).status).toBe(200);
    expect((await statusRoute(req("/x", { body: { status: "published" } }), ctx("projects", id))).status).toBe(200);
    expect((await collectionsFor(t.db).projects.findOne({ slug: "alpha" }))?.status).toBe("published");
    expect((await deleteRoute(req("/x", { method: "DELETE" }), ctx("projects", id))).status).toBe(409);
    expect((await statusRoute(req("/x", { body: { status: "draft" } }), ctx("projects", id))).status).toBe(200);
    expect((await deleteRoute(req("/x", { method: "DELETE" }), ctx("projects", id))).status).toBe(200);
    expect((await patchRoute(req("/x", { method: "PATCH", body: { title: "x" } }), ctx("projects", id))).status).toBe(404);
  });

  it("status body is strict", async () => {
    const id = await create();
    for (const body of [{ status: "archived" }, { status: "published", extra: 1 }, {}]) {
      expect((await statusRoute(req("/x", { body }), ctx("projects", id))).status).toBe(422);
    }
  });

  it("profile and settings", async () => {
    const p = { name: "T", headline: "H", identity: "I", bio: "", socialLinks: [{ label: "Site", url: "https://t.test" }] };
    expect((await profileRoute(req("/x", { method: "PUT", body: p }))).status).toBe(200);
    expect((await profileStatusRoute(req("/x", { body: { status: "published" } }))).status).toBe(200);
    expect((await profileRoute(req("/x", { method: "PUT", body: { socialLinks: [{ label: "x", url: "javascript:1" }] } }))).status).toBe(422);

    expect((await settingsRoute(req("/x", { method: "PUT", body: { defaultTheme: "dark" } }))).status).toBe(409); // not seeded
    await seedDatabase(t.db);
    expect((await settingsRoute(req("/x", { method: "PUT", body: { defaultTheme: "dark" } }))).status).toBe(200);
    expect((await settingsRoute(req("/x", { method: "PUT", body: { defaultTheme: "neon" } }))).status).toBe(422);
  });
});
