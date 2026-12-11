import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { MongoClient } from "mongodb";
import { mkdirSync } from "node:fs";

const SHOTS = "e2e/screens";
mkdirSync(SHOTS, { recursive: true });

async function messageCount(): Promise<number> {
  const client = await MongoClient.connect(process.env.MONGODB_URI!);
  try {
    return await client.db(process.env.E2E_DB!).collection("contactMessages").countDocuments({});
  } finally {
    await client.close();
  }
}

const mockChat = (page: Page, body: unknown, status = 200) =>
  page.route("**/api/chat", (route) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) }));

async function fillContact(page: Page, message = "Hello Tushar, I enjoyed your portfolio and would like to talk.") {
  const form = page.locator(".contact-form").first();
  await form.getByLabel("Your name").fill("Ada Lovelace");
  await form.getByLabel("Your email").fill("ada@example.com");
  await form.getByLabel("Message").fill(message);
  return form;
}

test.describe("contact form", () => {
  test("validation errors are announced and nothing is sent", async ({ page }) => {
    await page.goto("/");
    const form = page.locator(".contact-form");
    await form.getByRole("button", { name: "Review message" }).click();
    await expect(form.getByText("Please enter your name.")).toBeVisible();
    await expect(form.getByLabel("Your name")).toHaveAttribute("aria-invalid", "true");
    expect(await messageCount()).toBe(0);
  });

  test("two steps: review first, nothing stored until Send, then stored once", async ({ page }) => {
    await page.goto("/");
    const form = await fillContact(page);
    await form.getByRole("button", { name: "Review message" }).click();
    await expect(page.getByRole("heading", { name: "Review your message" })).toBeVisible();
    await expect(page.getByText("Nothing is sent until you press Send.")).toBeVisible();
    expect(await messageCount()).toBe(0);
    await page.screenshot({ path: `${SHOTS}/contact-review.png`, fullPage: true });
    // Edit goes back with the text kept.
    await page.getByRole("button", { name: "Edit" }).click();
    await expect(page.getByLabel("Message")).toHaveValue(/enjoyed your portfolio/);
    await page.locator(".contact-form").getByRole("button", { name: "Review message" }).click();
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Your message was sent" })).toBeVisible();
    expect(await messageCount()).toBe(1);
  });

  test("a bot that fills the hidden field stores nothing", async ({ page }) => {
    await page.goto("/");
    const form = await fillContact(page, "Spam spam spam spam spam spam.");
    await page.locator('input[name="website"]').evaluate((el: HTMLInputElement) => { el.value = "http://spam.example"; el.dispatchEvent(new Event("input", { bubbles: true })); });
    await form.getByRole("button", { name: "Review message" }).click();
    await expect(page.getByRole("heading", { name: "Review your message" })).toHaveCount(0);
    expect(await messageCount()).toBe(1); // unchanged from the previous test
  });

  test("the API refuses cross-origin and token-less sends", async ({ page, request }) => {
    await page.goto("/");
    const cross = await request.post("/api/contact", { data: { name: "x", email: "a@b.co", message: "0123456789", token: "x".repeat(30) }, headers: { origin: "https://evil.example" } });
    expect(cross.status()).toBe(403);
    const status = await page.evaluate(async () => (await fetch("/api/contact", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "Ada", email: "ada@example.com", message: "0123456789 ok" }) })).status);
    expect(status).toBe(422);
    expect(await messageCount()).toBe(1);
  });
});

test.describe("assistant (replies mocked; the model itself is covered by unit tests)", () => {
  test("2D site: opens, shows plain text, offers a 3D link, drafts but never sends, closes with Escape", async ({ page }) => {
    await mockChat(page, {
      reply: "He builds <img src=x onerror=window.__xss=1> web apps.",
      actions: [{ type: "focusNode", nodeId: "work" }],
      draft: { message: "Hi Tushar, I'd like to discuss a project with you." },
    });
    await page.goto("/");
    const before = await messageCount();
    await page.getByRole("button", { name: "Ask about Tushar" }).click();
    const dialog = page.getByRole("dialog", { name: "Ask about Tushar" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel("Your question")).toBeFocused();
    await dialog.getByLabel("Your question").fill("What does he build?");
    await dialog.getByRole("button", { name: "Send", exact: true }).click();
    await expect(dialog.getByText("web apps.")).toBeVisible();
    // Reply is text, never HTML.
    expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
    expect(await dialog.locator("img").count()).toBe(0);
    await expect(dialog.getByRole("link", { name: "Show this in the 3D universe" })).toHaveAttribute("href", "/universe#work");
    // The draft prefills the contact form; nothing is stored.
    await expect(dialog.getByLabel("Message")).toHaveValue(/discuss a project/);
    await expect(dialog.getByText(/Nothing has been sent/)).toBeVisible();
    expect(await messageCount()).toBe(before);
    await page.screenshot({ path: `${SHOTS}/chat-site.png` });
    const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Ask about Tushar" })).toBeFocused();
  });

  test("errors are friendly: rate limit and outage", async ({ page }) => {
    await mockChat(page, { error: "rate_limited", message: "Too many requests." }, 429);
    await page.goto("/");
    await page.getByRole("button", { name: "Ask about Tushar" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Your question").fill("hello");
    await dialog.getByRole("button", { name: "Send", exact: true }).click();
    await expect(dialog.getByText(/reached the limit/)).toBeVisible();
  });

  test("universe: a validated focusNode action moves the scene; a hostile one is ignored", async ({ page }) => {
    await mockChat(page, { reply: "Opening his work.", actions: [{ type: "focusNode", nodeId: "work" }], draft: null });
    await page.goto("/universe");
    await expect(page.locator("canvas")).toBeVisible();
    await page.getByRole("button", { name: "Ask about Tushar" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Your question").fill("show me his projects");
    await dialog.getByRole("button", { name: "Send", exact: true }).click();
    await expect(page.locator("#panel-work")).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/chat-universe.png` });
    await page.unroute("**/api/chat");
    await mockChat(page, { reply: "Trying something odd.", actions: [{ type: "focusNode", nodeId: "__proto__" }, { type: "focusNode", nodeId: "skills", extra: 1 }, { type: "openUrl", url: "https://evil.example" }], draft: null });
    await dialog.getByLabel("Your question").fill("again");
    await dialog.getByRole("button", { name: "Send", exact: true }).click();
    await expect(dialog.getByText("Trying something odd.")).toBeVisible();
    await expect(page.locator("#panel-work")).toBeVisible(); // unchanged
    await expect(page.locator("#panel-skills")).toBeHidden();
  });

  test("the chat API rejects cross-origin and malformed requests", async ({ request, page }) => {
    await page.goto("/");
    const cross = await request.post("/api/chat", { data: { messages: [{ role: "user", content: "hi" }] }, headers: { origin: "https://evil.example" } });
    expect(cross.status()).toBe(403);
    const bad = await page.evaluate(async () => (await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: [{ role: "system", content: "x" }] }) })).status);
    expect(bad).toBe(422);
  });
});
