import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

/** The admin studio, signed in with the throw-away account that e2e/run.mjs creates. */
const SHOTS = "e2e/screens";
mkdirSync(SHOTS, { recursive: true });

const FAKE_KEY = "AIzaFakeKeyForTestsOnly_0123456789abcd";
const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");

async function axe(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
}

test.describe.configure({ mode: "serial" });

test.describe("admin studio", () => {
  let page: Page;
  const open = async (name: string) => {
    await page.getByRole("navigation", { name: "Admin" }).getByRole("link", { name, exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Admin" }).getByRole("link", { name, exact: true })).toHaveAttribute("aria-current", "page");
  };

  test.beforeAll(async ({ browser }) => { page = await (await browser.newContext()).newPage(); });
  test.afterAll(async () => { await page.context().close(); });

  test("sign in", async () => {
    await page.goto("/login");
    await axe(page);
    await page.screenshot({ path: `${SHOTS}/admin-login.png` });
    await page.getByLabel("Username").fill(process.env.E2E_ADMIN_USERNAME!);
    await page.getByLabel("Password", { exact: true }).fill(process.env.E2E_ADMIN_PASSWORD!);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
    await axe(page);
    await page.screenshot({ path: `${SHOTS}/admin-dashboard.png`, fullPage: true });
  });

  test("a saved Gemini key is never sent back, and the assistant's wording changes the site", async () => {
    await open("AI assistant");
    await page.getByLabel("Paste your key").fill(FAKE_KEY);
    await page.getByRole("button", { name: "Save key" }).click();
    await expect(page.getByText(`A key ending in ${FAKE_KEY.slice(-4)} is saved.`)).toBeVisible();
    await page.reload();
    expect(await page.content()).not.toContain(FAKE_KEY);

    await page.getByLabel("Welcome message").fill("Hello from the studio.");
    await page.getByLabel("Button and window title").fill("Chat with me");
    await page.getByRole("button", { name: "Save assistant" }).click();
    await expect(page.getByText("Assistant saved.")).toBeVisible();
    await axe(page);
    await page.screenshot({ path: `${SHOTS}/admin-assistant.png`, fullPage: true });

    const visitor = await page.context().browser()!.newPage({ reducedMotion: "reduce" });
    await visitor.goto("/");
    await visitor.getByRole("button", { name: "Chat with me" }).click();
    await expect(visitor.getByRole("dialog")).toContainText("Hello from the studio.");
    expect(await visitor.content()).not.toContain(FAKE_KEY);
    await visitor.close();

    // Empty boxes mean the built-in wording; later tests expect it.
    await page.getByLabel("Welcome message").fill("");
    await page.getByLabel("Button and window title").fill("");
    await page.getByRole("button", { name: "Save assistant" }).click();
    await expect(page.getByText("Assistant saved.")).toBeVisible();

    page.once("dialog", (d) => void d.accept());
    await page.getByRole("button", { name: "Remove key" }).click();
    await expect(page.getByText("Using the key from the server environment.")).toBeVisible();
  });

  test("social links get an icon: detected, or an uploaded picture", async () => {
    await open("Profile");
    const rows = page.locator(".links-editor fieldset");
    const before = await rows.count();
    await page.getByRole("button", { name: "Add link" }).click();
    const row = rows.nth(before);
    await row.getByLabel("Label").fill("My Git");
    await row.getByLabel("Address").fill("https://github.com/example-user");
    await expect(row.getByLabel("Icon")).toContainText("Auto-detect (GitHub)");
    await expect(row.locator("legend svg.social-icon")).toBeVisible();
    await row.getByLabel("Icon").selectOption("custom");
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="red"/></svg>';
    await row.getByLabel("Choose picture").setInputFiles({ name: "i.svg", mimeType: "image/svg+xml", buffer: Buffer.from(svg) });
    await expect(row.locator("legend img.social-icon")).toBeVisible();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("Saved.", { exact: true })).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/admin-links.png`, fullPage: true });
    const editor = page.url();
    await page.goto("/");
    await expect(page.locator('#contact a[href="https://github.com/example-user"] img.social-icon')).toHaveCount(1);
    await page.goto(editor);
    await rows.nth(before).getByRole("button", { name: "Remove link" }).click();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("Saved.", { exact: true })).toBeVisible();
  });

  test("the resume is replaced through the studio and served to visitors", async () => {
    await open("Resume");
    await page.locator("#resume-file").setInputFiles({ name: "cv.txt", mimeType: "application/pdf", buffer: Buffer.from("not a pdf") });
    await expect(page.getByText("Choose a PDF file.")).toBeVisible();
    await page.locator("#resume-file").setInputFiles({ name: "cv.pdf", mimeType: "application/pdf", buffer: PDF });
    await expect(page.getByText("Resume updated.")).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/admin-resume.png`, fullPage: true });
    const file = await page.request.get("/resume");
    expect(file.status()).toBe(200);
    expect(file.headers()["content-disposition"]).toContain("Resume.pdf");
    expect(await file.body()).toEqual(PDF);
    await page.goto("/");
    await expect(page.locator('#wake a[href="/resume"]')).toHaveCount(1);
    // The preview opens first; downloading is the second step.
    await page.locator('#wake a[href="/resume"]').click();
    const preview = page.getByRole("dialog", { name: "Resume preview" });
    await expect(preview).toBeVisible();
    const shown = await page.request.get("/resume?view=1");
    expect(shown.headers()["content-disposition"]).toContain("inline");
    expect(shown.headers()["x-frame-options"]).toBe("SAMEORIGIN");
    await page.screenshot({ path: `${SHOTS}/resume-preview.png` });
    const download = page.waitForEvent("download");
    await preview.getByRole("link", { name: "Download" }).click();
    expect((await download).suggestedFilename()).toContain("Resume.pdf");
    await preview.getByRole("button", { name: "Close preview" }).click();
    await expect(preview).toBeHidden();
  });

  test("display switches take parts of the home page away and bring them back", async () => {
    await page.goto("/login");
    await open("Site & display");
    const finale = page.getByRole("checkbox", { name: /Portfolio at the end/ });
    const save = page.getByRole("button", { name: "Save settings" });
    await finale.uncheck();
    await save.click();
    await expect(page.getByText("Settings saved.")).toBeVisible();
    await axe(page);
    await page.screenshot({ path: `${SHOTS}/admin-settings.png` });
    await page.goto("/");
    await expect(page.locator("#portfolio")).toHaveCount(0);

    await page.goto("/login");
    await open("Site & display");
    await finale.check();
    await save.click();
    await expect(page.getByText("Settings saved.")).toBeVisible();
    await page.goto("/");
    await expect(page.locator("#portfolio")).toHaveCount(1);
  });

  test("the admin APIs refuse visitors", async ({ request }) => {
    expect((await request.put("/api/admin/assistant/key", { data: { apiKey: FAKE_KEY } })).status()).toBeGreaterThanOrEqual(401);
    expect((await request.put("/api/admin/media/resume", { data: PDF })).status()).toBeGreaterThanOrEqual(401);
    expect((await request.delete("/api/admin/media/resume")).status()).toBeGreaterThanOrEqual(401);
  });
});
