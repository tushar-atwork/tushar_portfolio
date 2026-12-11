import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

const eslint = new ESLint({ cwd: process.cwd() });

async function violations(filePath: string, code: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath });
  return (result?.messages ?? []).filter((m) => m.ruleId === "no-restricted-imports").map((m) => m.message);
}

describe("import boundaries (ESLint)", () => {
  it("public pages cannot import raw DB access", async () => {
    expect(await violations("src/app/page.tsx", 'import { getDb } from "@/lib/db/client";\nexport default function P(){return null}\nvoid getDb;')).not.toHaveLength(0);
    expect(await violations("src/app/work/page.tsx", 'import { getCollections } from "../../lib/db/collections";\nvoid getCollections;')).not.toHaveLength(0);
  });
  it("public pages cannot import admin data", async () => {
    expect(await violations("src/app/page.tsx", 'import * as a from "@/lib/data/admin";\nvoid a;')).not.toHaveLength(0);
  });
  it("public pages and the chatbot may import the published-only layer", async () => {
    expect(await violations("src/app/page.tsx", 'import { getPublishedProfile } from "@/lib/data/public";\nvoid getPublishedProfile;')).toHaveLength(0);
    expect(await violations("src/lib/ai/retriever.ts", 'import { listApprovedAiNotes } from "../data/public";\nvoid listApprovedAiNotes;')).toHaveLength(0);
  });
  it("API routes (including chat/contact) cannot import raw DB", async () => {
    expect(await violations("src/app/api/chat/route.ts", 'import { getDb } from "@/lib/db/client";\nvoid getDb;')).not.toHaveLength(0);
  });
  it("the public data layer cannot import admin data", async () => {
    expect(await violations("src/lib/data/public.ts", 'import * as a from "./admin";\nvoid a;')).not.toHaveLength(0);
  });
  it("the rate limiter and data layer may use the DB", async () => {
    expect(await violations("src/lib/rate-limit/limiter.ts", 'import { getCollections } from "../db/collections";\nvoid getCollections;')).toHaveLength(0);
  });
  it("admin APIs may use admin data but not raw DB", async () => {
    expect(await violations("src/app/api/admin/projects/route.ts", 'import * as a from "@/lib/data/admin";\nvoid a;')).toHaveLength(0);
    expect(await violations("src/app/api/admin/projects/route.ts", 'import { getDb } from "@/lib/db/client";\nvoid getDb;')).not.toHaveLength(0);
  });
  it("Three.js is only importable from the scene directory", async () => {
    expect(await violations("src/app/page.tsx", 'import * as THREE from "three";\nvoid THREE;')).not.toHaveLength(0);
    expect(await violations("src/components/scene/Scene.tsx", 'import * as THREE from "three";\nvoid THREE;')).toHaveLength(0);
    expect(await violations("src/components/scene/Scene.tsx", 'import { getDb } from "@/lib/db/client";\nvoid getDb;')).not.toHaveLength(0);
  });
});