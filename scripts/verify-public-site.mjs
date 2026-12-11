// Usage: node scripts/verify-public-site.mjs <base-url> [<admin-path> --roundtrip [--ip=<x-vercel-forwarded-for>]]
//   Public checks run against whatever is published. --roundtrip additionally needs ADMIN_USERNAME and
//   ADMIN_PASSWORD (env) and creates ONE temporary project, publishes it, checks that the public site
//   updates immediately (on-demand revalidation), unpublishes it, checks that it disappears, then deletes it.
//   Optional: PROTECTION_BYPASS=<secret> for protected Vercel previews. --ip is for local Vercel simulation only.
const args = process.argv.slice(2);
const flags = Object.fromEntries(args.filter((a) => a.startsWith("--")).map((a) => a.slice(2).split("=")));
const [base, adminPath] = args.filter((a) => !a.startsWith("--"));
if (!base) { console.error("Usage: node scripts/verify-public-site.mjs <base-url> [<admin-path> --roundtrip]"); process.exit(2); }
const origin = new URL(base).origin;
const common = {
  ...(flags.ip ? { "x-vercel-forwarded-for": flags.ip } : {}),
  ...(process.env.PROTECTION_BYPASS ? { "x-vercel-protection-bypass": process.env.PROTECTION_BYPASS } : {}),
};
const call = (path, { method = "GET", headers = {}, body, redirect = "manual" } = {}) =>
  fetch(origin + path, { method, redirect, headers: { ...common, ...headers }, body });
let failed = 0;
const check = (name, pass, detail = "") => { console.log(`${pass ? "PASS" : "FAIL"}  ${name}${!pass && detail ? `  -> ${detail}` : ""}`); if (!pass) failed += 1; };
const count = (s, re) => (s.match(re) ?? []).length;

async function pageChecks(path, label) {
  const r = await call(path);
  const html = await r.text();
  check(`${label}: 200 HTML`, r.status === 200 && (r.headers.get("content-type") ?? "").includes("text/html"), r.status);
  check(`${label}: exactly one <h1> and one <main>`, count(html, /<h1[ >]/g) === 1 && count(html, /<main[ >]/g) === 1, `h1=${count(html, /<h1[ >]/g)} main=${count(html, /<main[ >]/g)}`);
  check(`${label}: lang, title, description, viewport, canonical`, /<html[^>]*lang="en"/.test(html) && /<title>[^<]+<\/title>/.test(html) && /<meta name="description"/.test(html) && /name="viewport"/.test(html) && /rel="canonical"/.test(html));
  check(`${label}: skip link, header nav and footer landmarks`, html.includes('href="#main"') && html.includes("<header") && html.includes("<footer") && html.includes('aria-label="Primary"'));
  check(`${label}: every <img> has alt`, count(html, /<img(?![^>]*\balt=)/g) === 0);
  check(`${label}: no javascript:/data: links`, !/href="(javascript|data):/i.test(html));
  check(`${label}: security headers`, !!r.headers.get("content-security-policy") && r.headers.get("x-frame-options") === "DENY" && r.headers.get("x-content-type-options") === "nosniff");
  check(`${label}: indexable (no noindex)`, !/noindex/i.test(r.headers.get("x-robots-tag") ?? "") && !/name="robots"[^>]*noindex/i.test(html));
  check(`${label}: no 3D/WebGL code referenced`, !/three|webgl|r3f/i.test([...html.matchAll(/src="([^"]+)"/g)].map((m) => m[1]).join(" ")));
  if (adminPath) check(`${label}: does not mention the private admin path`, !html.includes(adminPath));
  return { r, html };
}

const home = await pageChecks("/", "home");
check("home: theme script present", home.html.includes("localStorage.getItem(\"theme\")"));
check("home: cacheable (not no-store)", !/no-store/.test(home.r.headers.get("cache-control") ?? ""), home.r.headers.get("cache-control"));
await pageChecks("/projects", "projects index");
await pageChecks("/ai-lab", "AI Lab index");
let r = await call("/projects/this-slug-does-not-exist");
check("unknown project slug is 404", r.status === 404, r.status);
r = await call("/projects/..%2F..%2Fetc");
check("path-traversal slug is 404", r.status === 404, r.status);
r = await call("/ai-lab/nope");
check("unknown AI Lab slug is 404", r.status === 404, r.status);
r = await call("/robots.txt");
const robots = await r.text();
check("robots.txt: allows site, disallows /api/, lists sitemap, no admin path", /Allow: \//.test(robots) && /Disallow: \/api\//.test(robots) && /Sitemap:/.test(robots) && (!adminPath || !robots.includes(adminPath)));
r = await call("/sitemap.xml");
const sitemap = await r.text();
check("sitemap.xml: valid, no admin path, no login", r.status === 200 && sitemap.includes("<urlset") && !sitemap.includes("/login") && (!adminPath || !sitemap.includes(adminPath)), r.status);

if ("roundtrip" in flags) {
  const username = process.env.ADMIN_USERNAME, password = process.env.ADMIN_PASSWORD;
  if (!adminPath || !username || !password) { console.error("--roundtrip needs <admin-path>, ADMIN_USERNAME and ADMIN_PASSWORD"); process.exit(2); }
  r = await call("/api/admin/auth/login", { method: "POST", headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify({ username, password }) });
  check("roundtrip: admin login", r.status === 200, r.status);
  const cookie = { Cookie: (r.headers.get("set-cookie") ?? "").split(";")[0] };
  const info = await (await call("/api/admin/auth/session", { headers: cookie })).json();
  const h = { ...cookie, Origin: origin, "x-csrf-token": info.csrfToken, "Content-Type": "application/json" };
  const slug = `pubcheck-${Date.now().toString(36)}`;
  const title = `Public check ${slug}`;
  const draft = { slug, title, summary: "Temporary item created by verify-public-site", problem: "Problem <b>text</b>", solution: "", myContribution: "", technologies: ["TypeScript"], features: [], architectureOverview: "", featured: false, order: 999 };
  r = await call("/api/admin/content/projects", { method: "POST", headers: h, body: JSON.stringify(draft) });
  const id = (r.status === 201 ? await r.json() : {}).id;
  check("roundtrip: draft created", r.status === 201, r.status);
  r = await call(`/projects/${slug}`);
  check("roundtrip: a DRAFT is not public (404)", r.status === 404, r.status);
  check("roundtrip: a DRAFT is not on the home page or in the sitemap", !(await (await call("/")).text()).includes(title) && !(await (await call("/sitemap.xml")).text()).includes(slug));
  r = await call(`/api/admin/content/projects/${id}/status`, { method: "POST", headers: h, body: JSON.stringify({ status: "published" }) });
  check("roundtrip: publish", r.status === 200, r.status);
  r = await call(`/projects/${slug}`);
  const detail = await r.text();
  check("roundtrip: published project page is live immediately (on-demand revalidation)", r.status === 200 && detail.includes(title), r.status);
  check("roundtrip: stored text is escaped, not rendered as HTML", detail.includes("Problem &lt;b&gt;text&lt;/b&gt;") && !detail.includes("<b>text</b>"));
  check("roundtrip: project page structure (one h1, back link, canonical)", count(detail, /<h1[ >]/g) === 1 && detail.includes('href="/#work"') && detail.includes(`/projects/${slug}`));
  check("roundtrip: appears on the home page", (await (await call("/")).text()).includes(title));
  check("roundtrip: appears in the sitemap", (await (await call("/sitemap.xml")).text()).includes(`/projects/${slug}`));
  r = await call(`/api/admin/content/projects/${id}/status`, { method: "POST", headers: h, body: JSON.stringify({ status: "draft" }) });
  check("roundtrip: unpublish", r.status === 200, r.status);
  check("roundtrip: unpublished project is gone from its page", (await call(`/projects/${slug}`)).status === 404);
  check("roundtrip: and gone from the home page and sitemap", !(await (await call("/")).text()).includes(title) && !(await (await call("/sitemap.xml")).text()).includes(slug));
  r = await call(`/api/admin/content/projects/${id}`, { method: "DELETE", headers: h });
  check("roundtrip: temporary draft deleted", r.status === 200, r.status);
  await call("/api/admin/auth/logout", { method: "POST", headers: h });
}
console.log(failed ? `\n${failed} check(s) FAILED` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
