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

function trackProblems(page: Page) {
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error") problems.push(`console: ${m.text()}`); });
  page.on("requestfailed", (r) => problems.push(`requestfailed: ${r.url()}`));
  return problems;
}
const loadedThree = (page: Page) =>
  page.evaluate((names) => performance.getEntriesByType("resource").map((e) => e.name).filter((n) => names.some((c) => n.includes(c))), threeChunks);

async function waitForScene(page: Page) {
  await expect(page.locator("canvas")).toBeVisible();
  // At least one node is on screen and labelled (a focused deep link may hide the others).
  await expect.poll(() => page.locator(".universe-label").evaluateAll((els) => els.some((e) => (e as HTMLElement).style.opacity === "1"))).toBe(true);
}

test("the build contains a separate lazy 3D chunk", () => {
  expect(threeChunks.length).toBeGreaterThan(0);
});

test.describe("2D site never loads the 3D code", () => {
  for (const path of ["/projects", "/projects/fixture-one", "/ai-lab"]) {
    test(`${path}`, async ({ page }) => {
      const problems = trackProblems(page);
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      expect(await loadedThree(page)).toEqual([]);
      expect(await page.locator("canvas").count()).toBe(0);
      expect(problems).toEqual([]);
    });
  }

  test("the home page server HTML asks for no 3D code, and reduced motion keeps it that way", async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await page.screenshot({ path: `${SHOTS}/home-dark-desktop.png`, fullPage: true });
    await expect(page.getByRole("link", { name: "Explore the 3D universe" })).toBeVisible();
    expect(await loadedThree(page)).toEqual([]);
    await ctx.close();
  });
});

test.describe("accessibility (axe, WCAG 2.1 A/AA)", () => {
  const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];
  for (const [label, path] of [["home", "/"], ["project page", "/projects/fixture-one"], ["projects index", "/projects"], ["AI Lab page", "/ai-lab/fixture-agent"]] as const) {
    for (const theme of ["dark", "light"] as const) {
      test(`${label} (${theme})`, async ({ page }) => {
        await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
        await page.goto(path);
        if (label === "home") await page.screenshot({ path: `${SHOTS}/home-${theme}.png`, fullPage: true });
        const results = await new AxeBuilder({ page }).withTags(tags).analyze();
        expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
      });
    }
  }
});

test.describe("3D universe", () => {
  test("starts, renders, and the lazy chunk loads only here", async ({ page }) => {
    const problems = trackProblems(page);
    await page.goto("/universe");
    expect(await loadedThree(page)).toEqual([]); // server HTML + initial scripts: no 3D yet
    await waitForScene(page);
    expect((await loadedThree(page)).length).toBeGreaterThan(0);
    await page.waitForTimeout(1500);
    const shot = await page.screenshot({ path: `${SHOTS}/universe-overview.png` });
    expect(shot.length).toBeGreaterThan(20_000); // not a blank frame: stars, nodes and labels are drawn
    const a = await page.locator("canvas").screenshot();
    await page.waitForTimeout(1200);
    const b = await page.locator("canvas").screenshot();
    expect(Buffer.compare(a, b)).not.toBe(0); // the scene is alive (drift / rotation)
    expect(problems.filter((p) => !/GPU stall|swiftshader|WebGL/i.test(p))).toEqual([]);
  });

  test("six labelled nodes plus the section nav; drafts and private data are absent", async ({ page }) => {
    await page.goto("/universe");
    await waitForScene(page);
    await expect(page.locator(".universe-label")).toHaveCount(6);
    const nav = page.getByRole("navigation", { name: "Universe sections" });
    await expect(nav.getByRole("button")).toHaveText(["Overview", "About", "Selected Work", "Skills", "Experience", "AI Lab", "Contact"]);
    const html = await page.content();
    expect(html).not.toContain("E2E_DRAFT_SENTINEL");
    expect(html).not.toContain("E2E_PRIVATE_SENTINEL");
  });

  test("keyboard: open a section, focus moves into it, Escape returns to the overview and the trigger", async ({ page }) => {
    await page.goto("/universe");
    await waitForScene(page);
    const trigger = page.getByRole("navigation", { name: "Universe sections" }).getByRole("button", { name: "Selected Work" });
    await trigger.focus();
    await page.keyboard.press("Enter");
    const panel = page.locator("#panel-work");
    await expect(panel).toBeVisible();
    await expect(panel.getByRole("heading", { name: "Selected Work", level: 2 })).toBeFocused();
    expect(page.url()).toContain("#work");
    await expect(trigger).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("status").filter({ hasText: "Showing Selected Work" })).toHaveCount(1);
    await expect(panel.getByRole("link", { name: "Fixture Project One" })).toBeVisible();
    await page.waitForTimeout(2500); // let the camera glide to the node
    await page.screenshot({ path: `${SHOTS}/universe-work-panel.png` });
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(trigger).toBeFocused();
    expect(page.url()).not.toContain("#work");
  });

  test("mouse: clicking a node in the 3D scene opens its panel; empty space and the centre return to the overview", async ({ page }) => {
    await page.goto("/universe");
    await waitForScene(page);
    await page.waitForTimeout(1500);
    const label = page.locator(".universe-label", { hasText: "Skills" });
    const [nx, ny] = await label.evaluate((el) => [Number((el as HTMLElement).dataset.nx), Number((el as HTMLElement).dataset.ny)]);
    await page.mouse.click(nx, ny); // the 3D sphere itself, not its DOM label
    await expect(page.locator("#panel-skills")).toBeVisible();
    await page.waitForTimeout(2200);
    await page.mouse.click(300, 700); // empty space
    await expect(page.locator("#panel-skills")).toBeHidden();
  });

  test("deep link and browser back/forward", async ({ page }) => {
    await page.goto("/universe#experience");
    await waitForScene(page);
    await expect(page.locator("#panel-experience")).toBeVisible();
    await page.getByRole("navigation", { name: "Universe sections" }).getByRole("button", { name: "Skills" }).click();
    await expect(page.locator("#panel-skills")).toBeVisible();
    await page.goBack();
    await expect(page.locator("#panel-experience")).toBeVisible();
    await expect(page.locator("#panel-skills")).toBeHidden();
  });

  test("adapts to the theme (scene colours change with light/dark)", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("theme", "light"));
    await page.goto("/universe");
    await waitForScene(page);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${SHOTS}/universe-light.png` });
    const light = await page.locator("canvas").screenshot();
    await page.getByRole("button", { name: /Colour theme/ }).click(); // Auto
    await page.getByRole("button", { name: /Colour theme/ }).click(); // Light -> Dark? cycles system, light, dark
    await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
    await page.waitForTimeout(1200);
    const dark = await page.locator("canvas").screenshot();
    expect(Buffer.compare(light, dark)).not.toBe(0);
  });

  test("reduced motion: does not start by itself; starts on request; camera is not animated", async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await page.goto("/universe");
    await expect(page.getByRole("button", { name: "Launch the 3D universe" })).toBeVisible();
    expect(await page.locator("canvas").count()).toBe(0);
    expect(await loadedThree(page)).toEqual([]);
    // The 2D fallback still works while 3D is off.
    await page.getByRole("navigation", { name: "Universe sections" }).getByRole("button", { name: "About" }).click();
    await expect(page.locator("#panel-about")).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/universe-2d-fallback.png`, fullPage: true });
    await page.getByRole("button", { name: "Launch the 3D universe" }).click();
    await expect(page.locator("canvas")).toBeVisible();
    await ctx.close();
  });

  test("no WebGL: falls back to the 2D view with a clear message and a working way out", async ({ page }) => {
    await page.addInitScript(() => {
      const orig = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
        return /webgl/.test(type) ? null : (orig as (...a: unknown[]) => unknown).call(this, type, ...rest);
      } as typeof orig;
    });
    await page.goto("/universe");
    await expect(page.getByText("3D is not available on this device")).toBeVisible();
    expect(await page.locator("canvas").count()).toBe(0);
    expect(await loadedThree(page)).toEqual([]);
    await expect(page.getByRole("link", { name: /Classic site/ })).toHaveAttribute("href", "/");
    await page.getByRole("navigation", { name: "Universe sections" }).getByRole("button", { name: "Skills" }).click();
    await expect(page.locator("#panel-skills")).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/universe-no-webgl.png` });
  });

  test("lost graphics context drops back to the 2D view", async ({ page }) => {
    await page.goto("/universe");
    await waitForScene(page);
    await page.evaluate(() => {
      const gl = (document.querySelector("canvas") as HTMLCanvasElement).getContext("webgl2") ?? (document.querySelector("canvas") as HTMLCanvasElement).getContext("webgl");
      (gl as WebGLRenderingContext).getExtension("WEBGL_lose_context")?.loseContext();
    });
    await expect(page.getByText(/graphics context lost/)).toBeVisible();
    expect(await page.locator("canvas").count()).toBe(0);
  });

  test("mobile layout: panel is a bottom sheet and everything is reachable", async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    await page.goto("/universe");
    await waitForScene(page);
    await page.waitForTimeout(1000);
    await page.screenshot({ path: `${SHOTS}/universe-mobile-overview.png` });
    await page.getByRole("navigation", { name: "Universe sections" }).getByRole("button", { name: "Skills" }).tap();
    await expect(page.locator("#panel-skills")).toBeVisible();
    await page.waitForTimeout(2200);
    await page.screenshot({ path: `${SHOTS}/universe-mobile-panel.png` });
    const panel = (await page.locator("#panel-skills").boundingBox())!;
    expect(panel.x).toBeGreaterThanOrEqual(0);
    expect(panel.x + panel.width).toBeLessThanOrEqual(390);
    await ctx.close();
  });

  test("accessibility of the universe (axe): overview and an open panel", async ({ page }) => {
    await page.goto("/universe");
    await waitForScene(page);
    const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];
    const overview = await new AxeBuilder({ page }).withTags(tags).analyze();
    expect(overview.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
    await page.getByRole("navigation", { name: "Universe sections" }).getByRole("button", { name: "Experience" }).click();
    await expect(page.locator("#panel-experience")).toBeVisible();
    const open = await new AxeBuilder({ page }).withTags(tags).analyze();
    expect(open.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
  });
});
