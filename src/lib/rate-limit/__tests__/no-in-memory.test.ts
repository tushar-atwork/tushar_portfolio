import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const dir = join(process.cwd(), "src", "lib", "rate-limit");
const sources = readdirSync(dir)
  .filter((f) => f.endsWith(".ts"))
  .map((f) => ({ file: f, text: readFileSync(join(dir, f), "utf8") }));

describe("production rate limiting is never in-memory", () => {
  it("rate-limit sources contain no in-memory maps, caches or arrays-as-stores", () => {
    for (const { file, text } of sources) {
      const code = text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
      expect(code, file).not.toMatch(/new\s+(Weak)?Map\b|new\s+Set\b|Map<|lru|in-?memory|memoryStore/i);
    }
  });

  it("MongoCounterStore is the only CounterStore implementation", () => {
    const impls = sources.flatMap(({ file, text }) => (text.match(/implements\s+CounterStore/g) ?? []).map(() => file));
    expect(impls).toEqual(["store.ts"]);
  });

  it("the limiter has no code path that allows a request after an error", () => {
    const limiter = sources.find((s) => s.file === "limiter.ts")!.text;
    // Every catch block in the limiter must return an 'unavailable' denial.
    const catches = limiter.match(/catch \(error\) \{[\s\S]*?\n  \}/g) ?? [];
    expect(catches.length).toBeGreaterThanOrEqual(3);
    for (const block of catches) expect(block).toMatch(/unavailable\(/);
    expect(limiter).not.toMatch(/ok:\s*true[^;]*catch/);
  });
});