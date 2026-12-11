import { defineConfig } from "@playwright/test";

/**
 * Browser tests run against a REAL production build (see e2e/run.mjs, which seeds a
 * throw-away database, builds, starts the server and tears everything down).
 * Uses the installed Google Chrome with software WebGL so no browser download is needed.
 */
export default defineConfig({
  testDir: "./e2e",
  testMatch: /.*\.spec\.ts/,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://127.0.0.1:3102",
    channel: "chrome",
    headless: true,
    launchOptions: { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl"] },
    viewport: { width: 1280, height: 800 },
    // Stands in for the header Vercel adds in production; the server fails closed without a client IP.
    extraHTTPHeaders: { "x-vercel-forwarded-for": "203.0.113.50" },
  },
});
