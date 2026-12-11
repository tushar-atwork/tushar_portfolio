// Usage: node scripts/verify-admin-flow.mjs <base-url> <admin-path> [--ip=<x-vercel-forwarded-for value>]
//   Credentials come from ADMIN_USERNAME and ADMIN_PASSWORD environment variables (never CLI arguments).
//   Optional: PROTECTION_BYPASS=<secret> sends x-vercel-protection-bypass for protected Vercel previews.
//   --media additionally runs a REAL Cloudinary round trip (uploads one 1x1 PNG, attaches it to a temporary draft, removes it again).
//   --ip is ONLY for local runs that simulate Vercel (VERCEL=1). On a real deployment omit it.
//
// Exercises the real HTTP surface: private URL, direct internal route, login, authenticated
// dashboard, API cookie delivery, refresh, logout, and post-logout denial.
const args = process.argv.slice(2);
const flags = Object.fromEntries(args.filter((a) => a.startsWith("--")).map((a) => a.slice(2).split("=")));
const [base, adminPath] = args.filter((a) => !a.startsWith("--"));
const password = process.env.ADMIN_PASSWORD;
const username = process.env.ADMIN_USERNAME;
if (!base || !adminPath || !password || !username) {
  console.error("Usage: ADMIN_USERNAME=... ADMIN_PASSWORD=... node scripts/verify-admin-flow.mjs <base-url> <admin-path> [--ip=1.2.3.4]");
  process.exit(2);
}

const origin = new URL(base).origin;
const common = {
  ...(flags.ip ? { "x-vercel-forwarded-for": flags.ip } : {}),
  ...(process.env.PROTECTION_BYPASS ? { "x-vercel-protection-bypass": process.env.PROTECTION_BYPASS } : {}),
};
const call = (path, { method = "GET", headers = {}, body, redirect = "manual" } = {}) =>
  fetch(origin + path, { method, redirect, headers: { ...common, ...headers }, body });
const login = (pw, headers = { Origin: origin }, user = username) =>
  call("/api/admin/auth/login", { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify({ username: user, password: pw }) });

let failed = 0;
const check = (name, pass, detail = "") => {
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}${!pass && detail ? `  -> ${detail}` : ""}`);
  if (!pass) failed += 1;
};
const loc = (res) => res.headers.get("location") ?? "";

// --- unauthenticated surface ---
let r = await call("/login");
check("/login is reachable without authentication", r.status === 200 && (await r.text()).includes("Sign in"), r.status);
check("/login: noindex + no-store", /noindex/.test(r.headers.get("x-robots-tag") ?? "") && /no-store/.test(r.headers.get("cache-control") ?? ""));
check("/login: security headers present", !!r.headers.get("content-security-policy") && r.headers.get("x-frame-options") === "DENY");

for (const p of ["/admin-console", "/admin-console/login"]) {
  r = await call(p);
  check(`direct internal route ${p} returns 404`, r.status === 404, r.status);
}
r = await call(`/${adminPath}`);
check("private URL: dashboard redirects to /login when unauthenticated", [301, 302, 303, 307, 308].includes(r.status) && loc(r).endsWith("/login"), `${r.status} ${loc(r)}`);
r = await call("/api/admin/auth/session");
check("admin API without a cookie is 401", r.status === 401, r.status);
r = await call("/api/admin/auth/logout", { method: "POST", headers: { Origin: origin } });
check("admin mutating API without a cookie is 401", r.status === 401, r.status);

// --- public site does not disclose the admin path ---
for (const p of ["/", "/robots.txt", "/sitemap.xml"]) {
  const text = await (await call(p)).text();
  check(`public ${p} does not mention the private admin path`, !text.includes(adminPath));
}

// --- login ---
r = await login("definitely-wrong-password");
check("wrong password: generic 401, no cookie", r.status === 401 && !r.headers.get("set-cookie"), r.status);
r = await login(password, { Origin: origin }, "not-the-admin");
check("wrong username with the right password: same generic 401", r.status === 401 && !r.headers.get("set-cookie") && (await r.text()) === JSON.stringify({ error: "invalid_credentials" }), r.status);
r = await login(password, {});
check("login without Origin header is rejected (403)", r.status === 403, r.status);
r = await login(password, { Origin: "https://evil.example" });
check("login from a foreign Origin is rejected (403)", r.status === 403, r.status);

r = await login(password);
check("correct password: 200", r.status === 200, r.status);
const setCookie = r.headers.get("set-cookie") ?? "";
const pair = setCookie.split(";")[0];
const secureExpected = origin.startsWith("https://");
check("cookie: HttpOnly, SameSite=Lax, Path=/", /HttpOnly/i.test(setCookie) && /SameSite=Lax/i.test(setCookie) && /Path=\//i.test(setCookie), setCookie.replace(/=[^;]+/, "=<redacted>"));
check(`cookie: Secure flag ${secureExpected ? "present (https)" : "n/a (http)"}`, !secureExpected || /;\s*Secure/i.test(setCookie));
check("cookie: has Max-Age (expiry) and no Domain attribute", /Max-Age=\d+/i.test(setCookie) && !/Domain=/i.test(setCookie));
check("login response never contains the password", !(await r.text()).includes(password));
const cookie = { Cookie: pair };

// --- authenticated ---
r = await call(`/${adminPath}`, { headers: cookie });
let html = await r.text();
check("authenticated dashboard at the private URL: 200 and rendered", r.status === 200 && html.includes("Dashboard"), r.status);
check("dashboard: noindex + no-store", /noindex/.test(r.headers.get("x-robots-tag") ?? "") && /no-store/.test(r.headers.get("cache-control") ?? ""));
r = await call(`/${adminPath}`, { headers: cookie });
check("page refresh keeps the session", r.status === 200);
r = await call("/login", { headers: cookie });
check("/login while signed in redirects to the dashboard", [307, 308, 302, 303].includes(r.status) && loc(r).endsWith(`/${adminPath}`), `${r.status} ${loc(r)}`);
r = await call("/api/admin/auth/session", { headers: cookie });
const info = r.status === 200 ? await r.json() : {};
check("admin API receives the cookie (Path=/ across UI and API)", r.status === 200 && info.authenticated === true, r.status);
const csrf = info.csrfToken ?? "";

r = await call("/api/admin/auth/logout", { method: "POST", headers: { ...cookie, Origin: origin } });
check("logout without CSRF token is rejected (403)", r.status === 403, r.status);
r = await call("/api/admin/auth/logout", { method: "POST", headers: { ...cookie, Origin: "https://evil.example", "x-csrf-token": csrf } });
check("logout from a foreign Origin is rejected (403)", r.status === 403, r.status);

// --- Phase 4 CMS (creates one DRAFT, edits, publishes, unpublishes and deletes it again) ---
const jh = { ...cookie, Origin: origin, "x-csrf-token": csrf, "Content-Type": "application/json" };
const slug = `verify-${Date.now().toString(36)}`;
const proj = { slug, title: "Verify draft", summary: "temporary", problem: "", solution: "", myContribution: "", technologies: [], features: [], architectureOverview: "", featured: false, order: 99 };
r = await call("/api/admin/content/projects", { method: "POST", headers: { ...cookie, Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify(proj) });
check("CMS create without CSRF token is rejected (403)", r.status === 403, r.status);
r = await call("/api/admin/content/projects", { method: "POST", headers: jh, body: JSON.stringify({ ...proj, status: "published" }) });
check("CMS create cannot set status (422)", r.status === 422, r.status);
r = await call("/api/admin/content/projects", { method: "POST", headers: jh, body: JSON.stringify({ ...proj, liveUrl: "javascript:alert(1)" }) });
check("CMS rejects a javascript: URL (422)", r.status === 422, r.status);
r = await call("/api/admin/content/projects", { method: "POST", headers: jh, body: JSON.stringify(proj) });
const created = r.status === 201 ? await r.json() : {};
check("CMS create: 201 and returns an id", r.status === 201 && /^[0-9a-f]{24}$/.test(created.id ?? ""), r.status);
const api = `/api/admin/content/projects/${created.id}`;
r = await call(`/${adminPath}/projects`, { headers: cookie });
check("CMS list page shows the new draft", r.status === 200 && (await r.text()).includes("Verify draft"), r.status);
r = await call(`/${adminPath}/projects/${created.id}`, { headers: cookie });
check("CMS edit page renders", r.status === 200, r.status);
r = await call(`/${adminPath}/preview/projects/${created.id}`, { headers: cookie });
const previewHtml = await r.text();
check("CMS draft preview renders with the NOT public banner", r.status === 200 && previewHtml.includes("NOT public"), r.status);
r = await call(api, { method: "PATCH", headers: jh, body: JSON.stringify({ title: "Verify edited" }) });
check("CMS update: 200", r.status === 200, r.status);
r = await call(`${api}/status`, { method: "POST", headers: jh, body: JSON.stringify({ status: "published" }) });
check("CMS publish: 200", r.status === 200, r.status);
r = await call(api, { method: "DELETE", headers: jh });
check("CMS delete of a published record is refused (409)", r.status === 409, r.status);
r = await call(`${api}/status`, { method: "POST", headers: jh, body: JSON.stringify({ status: "draft" }) });
check("CMS unpublish: 200", r.status === 200, r.status);
r = await call(api, { method: "DELETE", headers: jh });
check("CMS delete of a draft: 200", r.status === 200, r.status);
r = await call(`/${adminPath}/audit`, { headers: cookie });
check("audit log page renders", r.status === 200, r.status);
r = await call(`/${adminPath}/settings`, { headers: cookie });
check("settings page renders", r.status === 200, r.status);
for (const p of ["profile", "ai-lab", "skills", "experience", "notes"]) {
  r = await call(`/${adminPath}/${p}`, { headers: cookie });
  check(`CMS page ${p} renders`, r.status === 200, r.status);
}
r = await call(`/${adminPath}/unknown-section`, { headers: cookie });
check("unknown CMS section is 404", r.status === 404, r.status);
for (const p of ["projects", "audit", "settings"]) {
  r = await call(`/${adminPath}/${p}`);
  check(`CMS page ${p} redirects to /login when unauthenticated`, [301, 302, 303, 307, 308].includes(r.status) && loc(r).endsWith("/login"), `${r.status} ${loc(r)}`);
}

// --- Phase 5 media (optional: --media) ---
{
  const jh2 = { ...cookie, Origin: origin, "x-csrf-token": csrf, "Content-Type": "application/json" };
  r = await call("/api/admin/media/sign", { method: "POST", headers: { ...cookie, Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify({ target: "projects.screenshots" }) });
  check("media sign without CSRF token is rejected (403)", r.status === 403, r.status);
  r = await call("/api/admin/media/sign", { method: "POST", headers: jh2, body: JSON.stringify({ target: "../x" }) });
  check("media sign rejects an unknown target (422)", r.status === 422, r.status);
  r = await call("/api/admin/media/images", { method: "PUT", headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify({ target: "profile.avatar", images: [] }) });
  check("media images without a session is 401", r.status === 401, r.status);
  if ("media" in flags) {
    const mslug = `vmedia-${Date.now().toString(36)}`;
    r = await call("/api/admin/content/projects", { method: "POST", headers: jh2, body: JSON.stringify({ slug: mslug, title: "Media check", summary: "temporary", problem: "", solution: "", myContribution: "", technologies: [], features: [], architectureOverview: "", featured: false, order: 99 }) });
    const pid = (r.status === 201 ? await r.json() : {}).id;
    r = await call("/api/admin/media/sign", { method: "POST", headers: jh2, body: JSON.stringify({ target: "projects.screenshots" }) });
    const signText = await r.text();
    const ticket = r.status === 200 ? JSON.parse(signText) : {};
    check("media sign: 200, signed ticket, no API secret in the response", r.status === 200 && /^[0-9a-f]{40}$/.test(ticket.fields?.signature ?? "") && !/api_secret|secret/i.test(signText), r.status);
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
    const form = new FormData();
    for (const [k, v] of Object.entries(ticket.fields ?? {})) form.append(k, v);
    form.append("file", new Blob([png], { type: "image/png" }), "check.png");
    const up = await fetch(ticket.uploadUrl, { method: "POST", body: form });
    const upBody = await up.json().catch(() => ({}));
    check("direct upload to Cloudinary with the signed ticket", up.ok && String(upBody.public_id).startsWith("portfolio/projects/"), `${up.status} ${upBody.error?.message ?? ""}`);
    const pubId = upBody.public_id;
    // A tampered folder must be rejected by Cloudinary (signature covers it).
    const bad = new FormData();
    for (const [k, v] of Object.entries(ticket.fields ?? {})) bad.append(k, k === "folder" ? "portfolio/elsewhere" : v);
    bad.append("file", new Blob([png], { type: "image/png" }), "check.png");
    const badUp = await fetch(ticket.uploadUrl, { method: "POST", body: bad });
    check("upload with a tampered folder is rejected by Cloudinary", !badUp.ok, badUp.status);
    r = await call("/api/admin/media/images", { method: "PUT", headers: jh2, body: JSON.stringify({ target: "projects.screenshots", id: pid, images: [{ publicId: "portfolio/projects/doesNotExist12345", alt: "x" }] }) });
    check("attaching an id that was never uploaded is rejected (422)", r.status === 422, r.status);
    r = await call("/api/admin/media/images", { method: "PUT", headers: jh2, body: JSON.stringify({ target: "projects.screenshots", id: pid, images: [{ publicId: pubId, alt: "" }] }) });
    check("attaching without alt text is rejected (422)", r.status === 422, r.status);
    r = await call("/api/admin/media/images", { method: "PUT", headers: jh2, body: JSON.stringify({ target: "projects.screenshots", id: pid, images: [{ publicId: pubId, alt: "A one pixel test image" }] }) });
    const attached = r.status === 200 ? await r.json() : {};
    check("attach verified image: 200, size from Cloudinary", r.status === 200 && attached.images?.[0]?.width === 1 && attached.images?.[0]?.height === 1, r.status);
    const delivery = await fetch(`https://res.cloudinary.com/${ticket.cloudName}/image/upload/f_auto,q_auto,w_100,c_limit/${pubId}`);
    check("delivery URL serves the image", delivery.status === 200 && (delivery.headers.get("content-type") ?? "").startsWith("image/"), delivery.status);
    r = await call(`/${adminPath}/projects/${pid}`, { headers: cookie });
    check("editor page renders with the image manager", r.status === 200 && (await r.text()).includes("Screenshots"), r.status);
    r = await call("/api/admin/media/images", { method: "PUT", headers: jh2, body: JSON.stringify({ target: "projects.screenshots", id: pid, images: [] }) });
    const removed = r.status === 200 ? await r.json() : {};
    check("remove image: 200 and the asset is deleted from Cloudinary", r.status === 200 && removed.removed === 1 && removed.cloudDeleted === 1, `${r.status} ${JSON.stringify(removed)}`);
    r = await call(`/api/admin/content/projects/${pid}`, { method: "DELETE", headers: jh2 });
    check("temporary draft deleted", r.status === 200, r.status);
  }
}

// --- logout ---
r = await call("/api/admin/auth/logout", { method: "POST", headers: { ...cookie, Origin: origin, "x-csrf-token": csrf } });
check("logout with CSRF token: 200 and cookie cleared", r.status === 200 && /Max-Age=0/i.test(r.headers.get("set-cookie") ?? ""), r.status);
r = await call(`/${adminPath}`, { headers: cookie });
check("old cookie no longer opens the dashboard (session revoked server-side)", [301, 302, 303, 307, 308].includes(r.status) || r.status === 401, r.status);
r = await call("/api/admin/auth/session", { headers: cookie });
check("old cookie no longer works on the API (401)", r.status === 401, r.status);

console.log(failed ? `\n${failed} check(s) FAILED` : "\nAll checks passed");
process.exit(failed ? 1 : 0);