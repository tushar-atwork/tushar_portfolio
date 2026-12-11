import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...a: unknown[]) => revalidatePath(...a) }));
const fetchResource = vi.fn();
const destroyAsset = vi.fn();
vi.mock("@/lib/media/cloudinary", async (orig) => ({
  ...(await orig<typeof import("@/lib/media/cloudinary")>()),
  fetchResource: (...a: unknown[]) => fetchResource(...a),
  destroyAsset: (...a: unknown[]) => destroyAsset(...a),
}));

import { createSession } from "@/lib/auth/session";
import { serializeSessionCookie } from "@/lib/auth/request-guards";
import { closeMongoClient } from "@/lib/db/client";
import { collectionsFor } from "@/lib/db/collections";
import { ensureIndexes } from "@/lib/db/indexes";
import { RATE_POLICIES } from "@/lib/rate-limit/limiter";
import * as admin from "@/lib/data/admin";
import { openTestDb, testMongoUri, type TestDb } from "@/test/mongo";
import { PUT as imagesRoute } from "../images/route";
import { POST as signRoute } from "../sign/route";

const HOST = "site.test";
const SECRET = "SUPER_SECRET_API_SECRET_VALUE";
let t: TestDb;
let cookie: string;
let csrf: string;

beforeAll(async () => {
  t = await openTestDb("mediaroutes");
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
  vi.stubEnv("IP_HASH_SECRET", "i".repeat(48));
  vi.stubEnv("CLOUDINARY_CLOUD_NAME", "democloud");
  vi.stubEnv("CLOUDINARY_API_KEY", "123456");
  vi.stubEnv("CLOUDINARY_API_SECRET", SECRET);
  fetchResource.mockReset();
  destroyAsset.mockReset();
  const c = collectionsFor(t.db);
  await Promise.all([c.projects.deleteMany({}), c.adminSessions.deleteMany({}), c.usageCounters.deleteMany({})]);
  const s = await createSession({});
  cookie = serializeSessionCookie(s.token).split(";")[0]!;
  csrf = s.csrfToken;
});
afterEach(() => vi.unstubAllEnvs());

type Opts = { auth?: boolean; csrf?: string | null; origin?: string | null };
const req = (method: string, body: unknown, o: Opts = {}) => {
  const headers: Record<string, string> = { host: HOST, "content-type": "application/json" };
  if (o.auth !== false) headers.cookie = cookie;
  if (o.csrf !== null && o.auth !== false) headers["x-csrf-token"] = o.csrf ?? csrf;
  if (o.origin !== null) headers.origin = o.origin ?? `https://${HOST}`;
  return new Request(`https://${HOST}/api/admin/media/x`, { method, headers, body: JSON.stringify(body) });
};

describe("POST /api/admin/media/sign", () => {
  it("returns a signed ticket and never the API secret", async () => {
    const res = await signRoute(req("POST", { target: "projects.screenshots" }));
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).not.toContain(SECRET);
    const body = JSON.parse(text) as { cloudName: string; fields: { folder: string; signature: string; api_key: string } };
    expect(body).toMatchObject({ cloudName: "democloud", fields: { folder: "portfolio/projects", api_key: "123456" } });
    expect(body.fields.signature).toMatch(/^[0-9a-f]{40}$/);
  });

  it("requires a session, Origin and CSRF; validates the target", async () => {
    expect((await signRoute(req("POST", { target: "profile.avatar" }, { auth: false }))).status).toBe(401);
    expect((await signRoute(req("POST", { target: "profile.avatar" }, { origin: "https://evil.test" }))).status).toBe(403);
    expect((await signRoute(req("POST", { target: "profile.avatar" }, { csrf: null }))).status).toBe(403);
    expect((await signRoute(req("POST", { target: "profile.avatar" }, { csrf: "bad" }))).status).toBe(403);
    expect((await signRoute(req("POST", { target: "../../etc" }))).status).toBe(422);
    expect((await signRoute(req("POST", { target: "profile.avatar", folder: "x" }))).status).toBe(422);
  });

  it("is rate limited per session and fails closed", async () => {
    const limit = RATE_POLICIES.uploadSession.limit;
    for (let i = 0; i < limit; i++) expect((await signRoute(req("POST", { target: "profile.avatar" }))).status).toBe(200);
    const res = await signRoute(req("POST", { target: "profile.avatar" }));
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBeTruthy();
  });

  it("returns a controlled 503 when Cloudinary is not configured", async () => {
    vi.stubEnv("CLOUDINARY_API_SECRET", "");
    expect((await signRoute(req("POST", { target: "profile.avatar" }))).status).toBe(503);
  });

  it("denies (503) when the rate-limit store is unavailable", async () => {
    vi.stubEnv("IP_HASH_SECRET", "short"); // limiter config error: cannot hash identifiers
    expect((await signRoute(req("POST", { target: "profile.avatar" }))).status).toBe(503);
  });
});

describe("PUT /api/admin/media/images", () => {
  const ID = "portfolio/projects/abcDEF123456";
  async function project() {
    const r = await admin.createContent("projects", {
      slug: "p", title: "P", summary: "s", problem: "", solution: "", myContribution: "", technologies: [], features: [],
      architectureOverview: "", featured: false, order: 0,
    });
    if (!r.ok) throw new Error("x");
    return r.id;
  }

  it("auth, Origin and CSRF are enforced before anything else", async () => {
    const body = { target: "projects.screenshots", id: "0".repeat(24), images: [] };
    expect((await imagesRoute(req("PUT", body, { auth: false }))).status).toBe(401);
    expect((await imagesRoute(req("PUT", body, { origin: "https://evil.test" }))).status).toBe(403);
    expect((await imagesRoute(req("PUT", body, { csrf: null }))).status).toBe(403);
    expect(fetchResource).not.toHaveBeenCalled();
    expect(destroyAsset).not.toHaveBeenCalled();
  });

  it("attaches, then removing an image deletes it from Cloudinary", async () => {
    const id = await project();
    fetchResource.mockResolvedValue({ publicId: ID, format: "png", bytes: 5000, width: 640, height: 480 });
    const ok = await imagesRoute(req("PUT", { target: "projects.screenshots", id, images: [{ publicId: ID, alt: "Shot" }] }));
    expect(ok.status).toBe(200);
    expect(destroyAsset).not.toHaveBeenCalled();
    const removed = await imagesRoute(req("PUT", { target: "projects.screenshots", id, images: [] }));
    expect(await removed.json()).toMatchObject({ ok: true, removed: 1 });
    expect(destroyAsset).toHaveBeenCalledWith(ID, expect.anything());
    expect(revalidatePath).toHaveBeenCalledWith("/projects");
  });

  it("rejects foreign ids and bad bodies without calling Cloudinary", async () => {
    const id = await project();
    const r = await imagesRoute(req("PUT", { target: "projects.screenshots", id, images: [{ publicId: "portfolio/profile/abcDEF123456", alt: "x" }] }));
    expect(r.status).toBe(422);
    expect((await imagesRoute(req("PUT", { target: "nope", images: [] }))).status).toBe(422);
    expect((await imagesRoute(req("PUT", { target: "projects.screenshots", id, images: [], extra: 1 }))).status).toBe(422);
    expect(fetchResource).not.toHaveBeenCalled();
  });

  it("a Cloudinary outage is a controlled 502 and nothing is saved", async () => {
    const id = await project();
    fetchResource.mockRejectedValue(new Error("down"));
    const r = await imagesRoute(req("PUT", { target: "projects.screenshots", id, images: [{ publicId: ID, alt: "Shot" }] }));
    expect(r.status).toBe(502);
    expect((await collectionsFor(t.db).projects.findOne({ slug: "p" }))?.screenshots).toEqual([]);
  });
});
