import { gzipSync } from "node:zlib";
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";

/**
 * Post-build bundle guard.
 *  1. Fails if any client chunk contains Three.js / R3F markers while no scene
 *     exists yet, or (later) if such a marker appears in a chunk referenced by
 *     the public home page's initial HTML. Phase 1 has no 3D code, so ANY
 *     marker is a failure; Phase 7 narrows this to "not in initial chunks".
 *  2. Measures the JS each PUBLIC page actually loads (script tags in its prerendered
 *     HTML, so admin-only chunks do not count) and enforces a per-page gzip budget.
 *  3. Keeps a looser total budget over every client chunk as a growth alarm.
 */

const ROOT = ".next/static";
const BUDGET_GZIP_KB = Number(process.env.BUNDLE_BUDGET_KB ?? 260); // all chunks, admin included
const PAGE_BUDGET_GZIP_KB = Number(process.env.BUNDLE_PAGE_BUDGET_KB ?? 150); // per public page (modern browsers; the framework runtime alone is ~120 KB)
const PUBLIC_PAGES = ["index.html", "projects.html", "ai-lab.html"];
const THREE_MARKERS = ["WebGLRenderer", "@react-three/fiber", "react-three-fiber"];

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

if (!existsSync(ROOT)) {
  console.error("No .next/static directory; run `npm run build` first.");
  process.exit(1);
}

const jsFiles = walk(ROOT).filter((f) => f.endsWith(".js"));
let totalGzip = 0;
const offenders = [];

for (const file of jsFiles) {
  const buf = readFileSync(file);
  totalGzip += gzipSync(buf).length;
  const text = buf.toString("utf8");
  if (THREE_MARKERS.some((m) => text.includes(m))) offenders.push(file);
}

const kb = totalGzip / 1024;
console.log(`Client JS: ${jsFiles.length} files, ${kb.toFixed(1)} KB gzip (budget ${BUDGET_GZIP_KB} KB)`);

let failed = false;

// Per-page: the scripts referenced by the prerendered HTML are what a visitor downloads.
const gz = new Map(jsFiles.map((f) => [f.replaceAll("\\", "/"), gzipSync(readFileSync(f)).length]));
for (const page of PUBLIC_PAGES) {
  const htmlPath = join(".next/server/app", page);
  if (!existsSync(htmlPath)) continue;
  const html = readFileSync(htmlPath, "utf8");
  // noModule scripts are legacy-browser polyfills that modern browsers never download.
  const tags = [...html.matchAll(/<script\b[^>]*\bsrc="\/_next\/(static\/[^"?]+\.js)[^>]*>/gi)].filter((m) => !/noModule/i.test(m[0]));
  const srcs = [...new Set(tags.map((m) => ".next/" + m[1]))];
  const bytes = srcs.reduce((n, f) => n + (gz.get(f) ?? 0), 0);
  const pageKb = bytes / 1024;
  const hasThree = srcs.some((f) => THREE_MARKERS.some((m) => readFileSync(f, "utf8").includes(m)));
  console.log(`  ${page.padEnd(14)} ${srcs.length} scripts, ${pageKb.toFixed(1)} KB gzip (budget ${PAGE_BUDGET_GZIP_KB} KB)${hasThree ? "  THREE.JS PRESENT" : ""}`);
  if (pageKb > PAGE_BUDGET_GZIP_KB) { console.error(`Over page budget: ${page}`); failed = true; }
  if (hasThree) failed = true;
}
if (offenders.length) {
  console.error("Three.js/R3F code found in client chunks:\n  " + offenders.join("\n  "));
  failed = true;
}
if (kb > BUDGET_GZIP_KB) {
  console.error(`Over budget: ${kb.toFixed(1)} KB > ${BUDGET_GZIP_KB} KB`);
  failed = true;
}
process.exit(failed ? 1 : 0);
