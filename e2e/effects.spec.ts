import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

const SHOTS = "e2e/screens";
mkdirSync(SHOTS, { recursive: true });

const field = (page: Page) => page.locator(".fx-layer canvas");

test.describe("home page 3D effects", () => {
  test("the particle field starts, changes with scrolling and can be switched off for good", async ({ page }) => {
    const problems: string[] = [];
    page.on("pageerror", (e) => problems.push(e.message));
    page.on("console", (m) => { if (m.type() === "error") problems.push(m.text()); });
    await page.goto("/");
    await expect(field(page)).toBeVisible();
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `${SHOTS}/home-fx-hero.png` });

    for (const [id, name] of [["about", "about"], ["work", "work"], ["skills", "skills"], ["contact", "contact"]] as const) {
      await page.evaluate((target) => document.getElementById(target)?.scrollIntoView({ behavior: "instant" }), id);
      await page.waitForTimeout(2500);
      await page.screenshot({ path: `${SHOTS}/home-fx-${name}.png` });
    }

    const toggle = page.getByRole("button", { name: /3D effects/ });
    await toggle.click();
    await expect(field(page)).toHaveCount(0);
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await page.reload();
    await expect(page.getByRole("button", { name: "3D effects: off" })).toBeVisible();
    await expect(field(page)).toHaveCount(0);
    expect(problems.filter((p) => !/GPU stall|swiftshader/i.test(p))).toEqual([]);
  });

  test("links stay clickable above the canvas", async ({ page }) => {
    await page.goto("/");
    await expect(field(page)).toBeVisible();
    await page.getByRole("link", { name: "View selected work" }).click();
    await expect(page).toHaveURL(/#work$/);
  });

  test("reduced motion: nothing 3D starts until the visitor asks", async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await page.goto("/");
    const toggle = page.getByRole("button", { name: "3D effects: off" });
    await expect(toggle).toBeVisible();
    await expect(page.locator("canvas")).toHaveCount(0);
    await toggle.click();
    await expect(field(page)).toBeVisible();
    await ctx.close();
  });

  test("mobile and axe: the field does not cause overflow or violations", async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    await page.goto("/");
    await expect(field(page)).toBeVisible();
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `${SHOTS}/home-fx-mobile.png` });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
    await ctx.close();
  });
});
