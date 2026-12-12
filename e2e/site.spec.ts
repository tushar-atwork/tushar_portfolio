import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { readdirSync, readFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const SHOTS = "e2e/screens";
mkdirSync(SHOTS, { recursive: true });

/** Chunks that contain Three.js (found by scanning the build output). */
const threeChunks = readdirSync(".next/static/chunks")
  .filter((f) => f.endsWith(".js"))
  .filter((f) => readFileSync(join(".next/static/chunks", f), "utf8").includes("WebGLRenderer"));

const loadedThree = (page: Page) =>
  page.evaluate((names) => performance.getEntriesByType("resource").map((e) => e.name).filter((n) => names.some((c) => n.includes(c))), threeChunks);

test("the build contains a separate lazy 3D chunk", () => {
  expect(threeChunks.length).toBeGreaterThan(0);
});

test.describe("pages other than the home page never load the 3D code", () => {
  for (const path of ["/projects", "/projects/fixture-one", "/ai-lab"]) {
    test(`${path}`, async ({ page }) => {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      expect(await loadedThree(page)).toEqual([]);
      expect(await page.locator("canvas").count()).toBe(0);
    });
  }

  test("the old universe address now leads home", async ({ page }) => {
    await page.goto("/universe");
    expect(new URL(page.url()).pathname).toBe("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });
});

test.describe("accessibility (axe, WCAG 2.1 A/AA)", () => {
  const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];
  for (const [label, path] of [["home", "/"], ["project page", "/projects/fixture-one"], ["projects index", "/projects"], ["AI Lab page", "/ai-lab/fixture-agent"]] as const) {
    test(label, async ({ page }) => {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      const results = await new AxeBuilder({ page }).withTags(tags).analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
    });
  }
});
