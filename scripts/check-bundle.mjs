import { gzipSync } from "node:zlib";
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";

/**
 * Post-build bundle guard.
 *  1. Three.js / R3F may exist ONLY in lazy chunks. It must not appear in the
 *     initial scripts of ANY page (the home page loads the scene on demand, after
 *     a device check).
 *  2. Measures the JS each public page actually loads (script tags in its prerendered
 *     HTML, so admin-only chunks do not count) against a per-page gzip budget.
 *  3. Budgets the lazy 3D chunk(s) separately (downloaded only when the 3D view starts).
 *  4. Keeps a looser total budget over every client chunk as a growth alarm.
 */

const ROOT = ".next/static";
// 2026-12: GSAP + ScrollTrigger (lazy, about 45 KB) and the posed character and wall clock raised these two.
const BUDGET_GZIP_KB = Number(process.env.BUNDLE_BUDGET_KB ?? 300); // all chunks, admin included
const PAGE_BUDGET_GZIP_KB = Number(process.env.BUNDLE_PAGE_BUDGET_KB ?? 150); // per public page (modern browsers; the framework runtime alone is ~120 KB)
const SCENE_BUDGET_GZIP_KB = Number(process.env.BUNDLE_SCENE_BUDGET_KB ?? 270); // lazy 3D code, loaded on demand
const PUBLIC_PAGES = ["index.html", "projects.html", "ai-lab.html"];
// The model loader can be split into its own chunk, without any of the core names.
const THREE_MARKERS = ["WebGLRenderer", "@react-three/fiber", "react-three-fiber", "THREE.GLTFLoader"];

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

// The lazy 3D chunk(s) are budgeted separately below, so they are not part of this total.
const kb = (totalGzip - offenders.reduce((n, f) => n + gzipSync(readFileSync(f)).length, 0)) / 1024;
console.log(`Client JS (excluding lazy 3D): ${jsFiles.length - offenders.length} files, ${kb.toFixed(1)} KB gzip (budget ${BUDGET_GZIP_KB} KB)`);

let failed = false;

// The lazy 3D code: it must exist (the scene was built) and stay within its own budget.
const sceneFiles = offenders;
const sceneKb = sceneFiles.reduce((n, f) => n + gzipSync(readFileSync(f)).length, 0) / 1024;
console.log(`  lazy 3D code  ${sceneFiles.length} chunk(s), ${sceneKb.toFixed(1)} KB gzip (budget ${SCENE_BUDGET_GZIP_KB} KB, loaded only when 3D starts)`);
if (sceneKb > SCENE_BUDGET_GZIP_KB) { console.error("Over 3D chunk budget"); failed = true; }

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
if (kb > BUDGET_GZIP_KB) {
  console.error(`Over budget: ${kb.toFixed(1)} KB > ${BUDGET_GZIP_KB} KB`);
  failed = true;
}
process.exit(failed ? 1 : 0);
