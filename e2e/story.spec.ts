import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const CHAPTERS = ["wake", "about", "commute", "skills", "experience", "break", "ai-lab", "gym", "prep", "work", "contact"];
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

const canvas = (page: Page) => page.locator(".fx-layer canvas");
/** The header link to a chapter. */
const navLink = (page: Page, id: string) => page.locator(`.site-header nav a[href$="#${id}"]`);

async function openWith3d(page: Page, path = "/") {
  await page.goto(path);
  await expect(page.locator(".fx-layer canvas[data-story]")).toBeVisible({ timeout: 30_000 });
}

/** Scrolls part of the way into a chapter and waits for the scene to arrive exactly there. */
async function visit(page: Page, id: string, fraction: number) {
  await page.evaluate(([id, fraction]) => {
    const el = document.getElementById(id as string)!;
    const header = document.querySelector<HTMLElement>(".site-header")!.offsetHeight;
    scrollTo(0, el.getBoundingClientRect().top + scrollY - header + el.offsetHeight * (fraction as number));
  }, [id, fraction]);
  // Not "has it stopped changing?": a slow software renderer can show one value twice while still gliding.
  const expected = CHAPTERS.indexOf(id) + fraction;
  await expect.poll(() => canvas(page).evaluate((c, want) => {
    const d = (c as HTMLElement).dataset;
    return d.settled === "true" && Math.abs(Number(d.story) - want) <= 0.011;
  }, expected), { timeout: 30_000 }).toBe(true);
  return canvas(page).evaluate((c) => (c as HTMLElement).dataset.state!);
}

async function axe(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
}

test.describe("the story in 3D", () => {
  test("every chapter plays, and scrolling back shows exactly what scrolling forward showed", async ({ page }) => {
    test.setTimeout(240_000);
    const problems: string[] = [];
    page.on("pageerror", (e) => problems.push(e.message));
    page.on("console", (m) => { if (m.type() === "error") problems.push(m.text()); });
    await openWith3d(page);

    const forward: string[] = [];
    for (const id of CHAPTERS.slice(0, -1)) {
      forward.push(await visit(page, id, 0.3));
      // Chapter text and scene stay together: the chapter being played is the one on screen.
      await expect(page.locator(`#${id} .chapter-inner`)).toHaveCSS("opacity", "1");
    }
    const backward: string[] = [];
    for (const id of CHAPTERS.slice(0, -1).reverse()) backward.unshift(await visit(page, id, 0.3));
    expect(backward).toEqual(forward);
    expect(new Set(forward).size).toBeGreaterThan(6);
    expect(problems.filter((p) => !/GPU stall|swiftshader/i.test(p))).toEqual([]);
  });

  test("Contact is one click away: header, hero button and direct link", async ({ page }) => {
    await openWith3d(page);
    const form = page.locator(".contact-form");
    for (const link of [
      page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Contact" }),
      page.getByRole("link", { name: "Get in touch" }),
    ]) {
      // The hero comes after the opening badge, so start from its chapter.
      await page.evaluate(() => document.getElementById("wake")!.scrollIntoView());
      await link.click();
      await expect(form.getByLabel("Your name")).toBeInViewport();
    }
    await openWith3d(page, "/#contact");
    await expect(form.getByLabel("Your name")).toBeInViewport();
    await expect.poll(() => canvas(page).getAttribute("data-story")).toMatch(/^10\./);
  });

  test("resizing the window keeps the visitor on the same chapter", async ({ page }) => {
    await openWith3d(page, "/#contact");
    for (const size of [{ width: 1000, height: 700 }, { width: 1280, height: 800 }]) {
      await page.setViewportSize(size);
      await expect.poll(() => canvas(page).getAttribute("data-story"), { timeout: 30_000 }).toMatch(/^10\./);
      await expect(page.locator(".contact-form").getByLabel("Your name")).toBeInViewport();
    }
  });

  test("skip goes to the scrollable portfolio, and replay starts the day again", async ({ page }) => {
    await openWith3d(page);
    await page.getByRole("button", { name: /Skip to portfolio/ }).click();
    await expect(page.locator("#portfolio-h")).toBeInViewport();
    await axe(page);
    await page.getByRole("button", { name: /Replay/ }).click();
    await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(2000);
    await page.getByRole("button", { name: /Pause/ }).click();
  });

  test("the laptop shows real project information and works from the keyboard", async ({ page }) => {
    await openWith3d(page);
    await navLink(page, "work").click();
    const first = page.getByRole("tab", { name: "Fixture Project One" });
    await expect(first).toHaveAttribute("aria-selected", "true");
    const panel = page.getByRole("tabpanel");
    await expect(panel).toContainText("Summary for Fixture Project One.");
    await expect(panel).toContainText("Accessible");
    await first.focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("tab", { name: "Fixture Project Two" })).toBeFocused();
    await expect(panel).toContainText("Summary for Fixture Project Two.");
    await expect(panel.getByRole("link", { name: "Fixture Project Two" })).toHaveAttribute("href", "/projects/fixture-two");
    await expect(page.getByText("E2E_DRAFT_SENTINEL")).toHaveCount(0);
    await axe(page);
  });

  test("can be switched off for good, leaving an ordinary readable page", async ({ page }) => {
    await openWith3d(page);
    const toggle = page.getByRole("button", { name: /3D effects/ });
    await toggle.click();
    await expect(canvas(page)).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("button", { name: "3D effects: off" })).toBeVisible();
    await expect(canvas(page)).toHaveCount(0);
    for (const id of CHAPTERS) await expect(page.locator(`#${id}`)).toBeAttached();
    await axe(page);
  });

  test("reduced motion: nothing 3D starts until the visitor asks", async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: "reduce" });
    const page = await context.newPage();
    await page.goto("/");
    const toggle = page.getByRole("button", { name: "3D effects: off" });
    await expect(toggle).toBeVisible();
    await expect(page.locator("canvas")).toHaveCount(0);
    await toggle.click();
    await expect(canvas(page)).toBeVisible();
    await context.close();
  });
});

test.describe("2D fallback", () => {
  test("without WebGL: every chapter, project and the contact form are there", async ({ page }) => {
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
        return type.startsWith("webgl") ? null : (original as (...a: unknown[]) => unknown).call(this, type, ...rest);
      } as typeof original;
    });
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(2000);
    await expect(page.locator("canvas")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /3D effects/ })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Placement preparation" })).toBeVisible();
    await expect(page.getByRole("tab", { name: "Fixture Project Two" })).toBeVisible();
    await navLink(page, "contact").click();
    await expect(page.locator(".contact-form").getByLabel("Your name")).toBeInViewport();
    await axe(page);
  });

  test("without JavaScript: all projects are listed and Contact is a plain link", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto("/");
    // Each summary is also in the portfolio that the 3D story ends with, hidden without JavaScript.
    await expect(page.locator("#work").getByText("Summary for Fixture Project One.")).toBeVisible();
    await expect(page.locator("#work").getByText("Summary for Fixture Project Two.")).toBeVisible();
    await navLink(page, "contact").click();
    await expect(page).toHaveURL(/#contact$/);
    await context.close();
  });
});

test.describe("phones (360px)", () => {
  test("no sideways scrolling, Contact and the assistant visible, no axe violations", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    await openWith3d(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    for (const link of [
      page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Contact" }),
      page.getByRole("button", { name: "Ask about Tushar" }),
    ]) await expect(link).toBeInViewport({ ratio: 1 });
    await navLink(page, "contact").tap();
    await expect(page.locator(".contact-form").getByLabel("Your name")).toBeInViewport();
    await axe(page);
    await context.close();
  });
});
