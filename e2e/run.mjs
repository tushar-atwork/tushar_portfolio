// Usage: npm run e2e
// Seeds a throw-away database on the LOCAL dev mongod (npm run dev:db must be running),
// builds and starts the site against it, runs the Playwright tests, then tears everything down.
// NOTE: this overwrites .next with a build of the test data; run `npm run build` afterwards for normal use.
import { spawn, spawnSync } from "node:child_process";
import { loadEnvFile } from "node:process";
import { randomBytes } from "node:crypto";
import { hash } from "@node-rs/argon2";
import { dropDb, seedFixtures } from "./fixtures.mjs";

loadEnvFile(".env.local");
const URI = process.env.MONGODB_URI;
const DB = "portfolio_e2e";
const PORT = 3102;
// A one-off admin account for the browser tests; your own credentials are not used.
const password = randomBytes(18).toString("base64url");
const admin = { ADMIN_USERNAME: "e2e-admin", // Next expands "$name" in environment values, so each dollar sign is escaped, as in .env files.
ADMIN_PASSWORD_HASH: (await hash(password)).replaceAll("$", "\\$"), E2E_ADMIN_USERNAME: "e2e-admin", E2E_ADMIN_PASSWORD: password };
const env = { ...process.env, ...admin, MONGODB_DB: DB, NEXT_PUBLIC_SITE_URL: `http://127.0.0.1:${PORT}`, E2E_BASE_URL: `http://127.0.0.1:${PORT}`, E2E_DB: DB,
  // Simulates Vercel's trusted client-IP header (see verify-admin-flow); the assistant is switched on with a FAKE key and its replies are mocked in the browser.
  VERCEL: "1", GOOGLE_GENERATIVE_AI_API_KEY: "e2e-fake-key-not-real" };

let server;
const stop = () => { if (server?.pid) spawnSync("taskkill", ["/PID", String(server.pid), "/T", "/F"], { stdio: "ignore" }); };
let code = 1;
try {
  await seedFixtures(URI, DB);
  console.log("Seeded test database", DB);
  const build = spawnSync("npx", ["next", "build"], { env, stdio: "inherit", shell: true });
  if (build.status !== 0) throw new Error("build failed");
  server = spawn("npx", ["next", "start", "-p", String(PORT)], { env, stdio: "ignore", shell: true });
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(`http://127.0.0.1:${PORT}/api/health`)).ok) break; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 1000));
  }
  const args = process.argv.slice(2);
  const t = spawnSync("npx", ["playwright", "test", ...args], { env, stdio: "inherit", shell: true });
  code = t.status ?? 1;
} catch (e) {
  console.error(e);
} finally {
  stop();
  await dropDb(URI, DB).catch(() => {});
  console.log("Stopped server and dropped", DB);
}
process.exit(code);
