import { gzipSync } from "node:zlib";
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";

/**
 * Post-build bundle guard.
 *  1. Fails if any client chunk contains Three.js / R3F markers while no scene
 *     exists yet, or (later) if such a marker appears in a chunk referenced by
 *     the public home page's initial HTML. Phase 1 has no 3D code, so ANY
 *     marker is a failure; Phase 7 narrows this to "not in initial chunks".
 *  2. Enforces a total gzip budget for initial client JS.
 */

const ROOT = ".next/static";
const BUDGET_GZIP_KB = Number(process.env.BUNDLE_BUDGET_KB ?? 200);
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
if (offenders.length) {
  console.error("Three.js/R3F code found in client chunks:\n  " + offenders.join("\n  "));
  failed = true;
}
if (kb > BUDGET_GZIP_KB) {
  console.error(`Over budget: ${kb.toFixed(1)} KB > ${BUDGET_GZIP_KB} KB`);
  failed = true;
}
process.exit(failed ? 1 : 0);
