# PROJECT_STATUS

Architecture: v4 (Next.js 16 on Vercel, MongoDB Atlas native driver + Zod, Cloudinary, Gemini via Vercel AI SDK; no Redis, no Docker, no separate backend, GSAP ScrollTrigger on the home story only (lazy), no Mongoose).

## Phase checklist

| # | Phase | Status |
|---|---|---|
| 1 | Foundation | Done, approved |
| 2 | Data layer and MongoDB limiter | Done; automated tests approved. **Vercel IP verification results still outstanding** |
| 3 | Admin auth and routing | **Implemented locally, awaiting approval. Vercel client-IP and admin-flow verification still outstanding; dev-server rewrite check pending restart** |
| 4 | Admin CMS (incl. AI Lab) | **Implemented locally, awaiting approval** (started on your instruction "continue Phase 4"; Phase 3 gates below are still open) |
| 5 | Media (Cloudinary) | **Implemented locally, awaiting approval** (Phase 4 approval was not given before this started; Phase 2 and 3 Vercel gates still open) |
| 6 | Public 2D site | **Implemented locally, awaiting approval** (Phases 4 and 5 were not explicitly approved before this started; Phase 2 and 3 Vercel gates still open) |
| 7 | 3D Digital Universe | **Implemented locally; you approved it in chat (2026-12-11)**. Vercel gates and real-device checks still open |
| 8 | AI chatbot | **Implemented locally, awaiting approval** (Phase 7 approval was given in chat; real Gemini calls NOT yet exercised: no API key available) |
| 9 | Contact flow | **Implemented locally, awaiting approval** (started together with Phase 8 on your instruction) |
| 10 | Hardening and launch | **Local items done; deployment items outstanding (need Vercel access)** |

## Current gate status (2026-12-11)

**Local success is not production approval.** Phase 4 was started on your instruction; the Phase 2 and 3 Vercel verifications below remain open and also gate the CMS (every CMS route depends on the same session and IP controls).

| Item | Status |
|---|---|
| Phase 3 implementation | Implemented locally, **awaiting approval** |
| Local verification | 157/157 tests pass; 30/30 admin-flow checks pass (production build, Vercel simulated). Not a Vercel result |
| Dashboard rewrite (`/${ADMIN_PATH}` to `/admin-console`) | Verified on a fresh production build only. **Still needs fresh dev-server verification**: the dev server on :3000 must be restarted so it reads `.env.local` |
| Vercel client-IP verification (Phase 2) | **Outstanding** (needs `DIAG_TOKEN` on a preview) |
| Phase 3 Vercel admin-flow verification | **Outstanding** |
| Diagnostic route `/api/diag/client-ip` | **Kept on purpose** until IP verification passes; protected by `DIAG_TOKEN` |
| Temporary credentials (`admin` / dev password) | **Local development only.** Must never be deployed to a publicly reachable Preview or Production. Final values to be supplied by the user |
| Security controls (IP validation, rate limiting, CSRF, Origin, sessions) | Unchanged; none weakened or bypassed |

## Phase 10 (local items) and fixes (2026-12-12)

**URGENT: a real MongoDB Atlas username and password were committed in `.env.example` (commit 9519a1c) and pushed to a public GitHub repository.** The file is cleaned in the working copy (not yet committed). Cleaning the file does not remove it from git history: **change that database user's password (or delete the user) in Atlas now**, then check the cluster's access list and data. Also replace the `DIAG_TOKEN` and the plaintext admin password that were in the same file, wherever they are used. Also rotate the Cloudinary API secret pasted in chat.

- **Error fixed:** the dev 500 (`ECONNREFUSED 127.0.0.1:27018`) was the local database not running. Run `npm run dev:db` in its own terminal before `npm run dev`.
- **Dev warnings fixed:** React "script tag" warning (new `ThemeScript`, per the Next.js guide) and the smooth-scroll notice. Remaining `THREE.Clock` deprecation comes from React Three Fiber, not this code.
- **Chat limit:** `settings.chat.perIpPerHour` now works; it can only tighten the built-in 20/hour, never raise it.
- **CSP reassessed:** kept as is. `script-src 'unsafe-inline'` is needed for Next.js inline scripts on statically rendered pages; a nonce would force every page to render per request. The other directives stay locked down (no objects, no framing, same-origin connections plus the Cloudinary upload API). Residual risk is limited because stored and AI text is only rendered as escaped text.
- **Backups:** see `BACKUPS.md`. No restore has been tested yet.
- **Checks:** tsc, ESLint, build, Vitest 34 files / 298 tests, Playwright 33/33; pages 141.5 KB, `/universe` 144.0 KB, lazy 3D 238.2 KB (all within budget).
- **Still needs you:** Vercel environment variables and deployment; client-IP, admin-flow and public-site verification there (then remove the diagnostic route); a live Gemini test; real-device 3D check; a restore test.

## Phases 8 and 9: AI assistant and contact flow (2026-12-11)

### Phase 8: assistant ("Ask about Tushar")
- **Endpoint:** `POST /api/chat` (AI SDK v7 `generateText` + `@ai-sdk/google`, model from `GEMINI_MODEL`). Non-streaming by design: smaller client bundle and a fully validated JSON reply.
- **Gate order, all before the model is called and all fail-closed:** same-origin, JSON and size cap (40 KB), strict schema (roles user/assistant only), per-IP limit (MongoDB, 20/hour), feature switches (`AI_ENABLED`, API key, `settings.chat.enabled`), input length (`maxInputChars`), daily request budget, daily token budget (reserved up front from a conservative estimate). No client IP, store down or misconfiguration returns a controlled 503. A model failure returns a generic 502 with no provider text.
- **Knowledge:** built only from the public data layer: published content plus notes that are published AND approved for chat. Drafts, admin notes, unapproved notes and contact messages are unreachable (leakage test with seeded private data).
- **Tools:** `focusNode` (returns a validated action; the browser validates it again with `parseFocusAction`; unknown or extra-key actions are dropped), `sendMessageToTushar` (prepares a DRAFT only: no database write, no sending), `lookupNotes` (read-only, approved notes).
- **Privacy:** conversations are not stored or logged; monitoring gets error metadata only. The widget says so.
- **UI:** lazy-loaded panel (Escape closes and returns focus), plain-text rendering only. The 2D site shows a "Show this in the 3D universe" link; the universe applies the action to the camera. The launcher is hidden unless `AI_ENABLED` and the API key are set (evaluated at build/revalidate time: redeploy after adding the key).

### Phase 9: contact flow
- **Two explicit steps:** `POST /api/contact/prepare` validates and returns a 15-minute token bound to a hash of the exact text; the visitor reviews and presses Send; `POST /api/contact` stores the message only with a matching token. Single use: the token id sits under the unique `confirmJti` index (replay returns 409).
- **Abuse controls:** same-origin, JSON-only, 16 KB cap, strict schema (no control characters, valid email), honeypot (silently ignored), MongoDB rate limits (prepare 20/hour, send 5/hour per IP), fail-closed. Client IPs are stored only as an HMAC hash.
- **Chat hand-off:** the assistant can only pre-fill the same form; the visitor adds name and email, reviews and presses Send.
- **Admin inbox:** `/admin-console/messages` (filters, plain-text display, mark read/archive/spam; delete only after archive or spam; audited without message text). Uses the existing session, Origin and CSRF checks.
- The Contact section always shows the form (links optional); the Contact node no longer requires social links.
- **Not done:** no email or push notification on a new message (no provider specified); messages appear in the admin inbox.

### Results
- tsc and ESLint clean; production build passes. Vitest: 34 files / 296 tests (new: contact 14, chat 16). Playwright: **33/33** (8 new: contact validation, review-before-send, honeypot, API refusals, assistant UI with mocked replies, hostile actions ignored, cross-origin chat refused, axe with the panel open).
- Bundle (gzip): pages 141.3 KB (budget 150), `/universe` 143.6 KB, lazy 3D 238.2 KB (budget 260), non-3D total 216.8 KB (alarm 260). The home page still loads no Three.js.
- Auth, sessions, CSRF, Origin checks, IP handling and published-only reads are unchanged. One rate-limit policy was added (`contactPrepareIp`); none weakened.

### Limitations and to-do
- **The real Gemini call has not been exercised** (no API key here). Tests use the SDK's mock model and the browser tests mock `/api/chat`. Set `GOOGLE_GENERATIVE_AI_API_KEY` (optionally `GEMINI_MODEL`) in Vercel, redeploy, and try it on a Preview. Prompt-injection resistance rests on the system prompt plus the fact that tools can neither write nor send; it has not been red-teamed against a live model.
- The per-IP chat limit uses the fixed policy (20/hour); `settings.chat.perIpPerHour` is not wired to the limiter yet.
- Fixed-window limiters allow up to 2x bursts across a window boundary (unchanged trade-off).
- e2e runs with `VERCEL=1` and an `x-vercel-forwarded-for` header standing in for Vercel; the real header still needs the outstanding Vercel IP verification.
- Everything was verified locally only.

## Phase 7: 3D Digital Universe (2026-12-11)

- **Route:** `/universe` (static ISR). The 2D site stays the default; its hero links to `/universe` and never loads 3D code.
- **Nodes:** About, Selected Work, Skills, Experience, AI Lab, Contact. A node appears only if enabled in Settings AND it has published content. Drafts and private data never reach the scene.
- **Stack:** React Three Fiber + Three.js lazy-loaded (`next/dynamic`, `ssr:false`) from `src/components/scene/` only (ESLint-enforced). Camera uses damped interpolation in `useFrame` (no GSAP). Zustand holds scene state.
- **Accessibility and fallbacks:** keyboard section nav, Escape returns to overview and the trigger, hash deep links with back/forward, live region. Reduced motion, save-data or low-end devices do not auto-start (a "Launch the 3D universe" button is offered). No WebGL or a lost context falls back to the 2D view with a message that stays visible.
- **Chatbot hook:** `applyFocusAction` validates `{type:"focusNode", nodeId}` strictly (unknown ids, extra keys rejected). Phase 8 uses it.
- **Final review (2026-12-11):** hero-card overlap at 1280x800 fixed; screenshots reviewed (dark/light overview, mobile overview and panel, no-WebGL fallback, reduced-motion view, desktop 2D home, open panel) and issues found were fixed (mobile hero covering a node, cramped panel heading, over-bright active node).
- **Security:** no changes to authentication, rate limiting, CSRF/Origin checks, IP handling or published-content restrictions.
- **Limitations:** 3D verified only in headless Chrome with software WebGL; real GPU and phone hardware untested. CSP not revisited yet (Phase 10). **Rotate the Cloudinary API secret that was pasted in chat before production.**
- `npm run e2e` overwrites `.next` with its test build; run `npm run build` afterwards.

## Phase 6: Public 2D site (2026-12-11)

### Delivered
- **Pages:** home (hero, About, Selected Work, Skills, Experience, AI Lab, Contact links), `/projects`, `/projects/[slug]`, `/ai-lab`, `/ai-lab/[slug]`, not-found, `sitemap.xml` (published URLs only). Section labels come from Settings (scene node labels). Sections with no published content are not rendered and not in the nav. With nothing published the home page shows only "Portfolio coming soon." (no invented content).
- **Published-only:** all pages read through `lib/data/public.ts` (ESLint-enforced). Draft slugs are 404; drafts, admin notes and the private admin path never appear (tested in HTML, metadata and sitemap).
- **Rendering and caching:** static pages with ISR (`revalidate = 3600`) plus **on-demand revalidation from the CMS** (home, indexes, detail page, sitemap), verified end to end: publish makes a page live immediately, unpublish removes it.
- **Accessibility:** skip link, header/nav/main/footer landmarks (exactly one `<main>` and one `<h1>` per page), labelled sections, required alt text, visible focus, reduced-motion respected, screen-reader text for skill levels and new-tab links, contrast-checked colour tokens. No client JS apart from the theme toggle.
- **Adaptive theme:** Auto / Light / Dark toggle, remembered per browser, default from Settings, applied before first paint (no flash).
- **Images:** responsive Cloudinary `<img>` (`f_auto,q_auto`, srcset, intrinsic size so no layout shift, lazy except the hero).
- **SEO:** per-page title, description, canonical, Open Graph and Twitter cards (site-wide share image fallback), Person JSON-LD (escaped so it cannot break out of its tag).
- **Safety:** stored text is rendered as plain escaped text; every link is re-validated as http(s) at render time; ids and cloud names are validated before building image URLs.
- **Resilience (found by a test):** one malformed stored record used to make the strict public parse throw and 500 the whole site. The public data layer now drops only the invalid record (or just its bad URL field), reports field paths to monitoring (never values), and the rest of the page renders. The leakage guarantees are unchanged.
- **Layout fix:** the root layout no longer wraps everything in `<main>`; each route group renders its own. This also removes a nested `<main>` in the Phase 4 admin pages.
- **Bundle measurement (the Phase 6 item you asked for):** `check:bundle` now measures the JS each public page actually loads, from its prerendered HTML (legacy noModule polyfills excluded): **138.2 KB gzip per page, budget 150 KB**. Almost all of it is the React and Next.js runtime (about 120 KB). The 20-chunk total (admin included) is 196.5 KB against a looser 260 KB alarm.

### Verification (run 2026-12-11)
| Check | Result |
|---|---|
| `npm run verify` (tsc, eslint, vitest, build, bundle) | Pass; **28 files, 239 tests** |
| New tests | real-database render tests of every public page (published-only, no private data, a11y structure, safe links, JSON-LD escaping, 404s, sitemap, empty state); public-layer tolerance tests |
| `scripts/verify-public-site.mjs --roundtrip` on a production build (Vercel simulated) | **all checks pass** (49): structure, headers, 404s, robots, sitemap, then draft not public, publish live immediately, text escaped, unpublish gone, cleanup |
| `scripts/verify-admin-flow.mjs` regression after the layout change | all checks pass |

Local only; **not verified on Vercel**. Run `node scripts/verify-public-site.mjs https://<preview> <ADMIN_PATH> --roundtrip` (admin credentials via `ADMIN_USERNAME` / `ADMIN_PASSWORD`; do not use the temporary password on a public preview) to verify on a deployment.

### Known limitations
- **Not checked in a real browser.** No screenshots, no visual QA, no screen-reader or automated axe run yet. Playwright and axe are Phase 10. Layout, spacing and the starfield hero are untested visually; expect a design pass once real content exists.
- **The build now needs the database** (pages are generated at build time). Vercel builds need `MONGODB_URI` and `MONGODB_DB` in the build environment; locally start `npm run dev:db` first.
- The contact section lists links only; the contact form and the "Ask about Tushar" chatbot are Phases 9 and 8. The 3D scene is Phase 7.
- The theme label does not update if the browser blocks storage (the theme still changes for that page).
- The Motion library was not added, to protect the bundle; animation is CSS only.
- Nothing is published yet. The four starter projects remain unpublished drafts until you approve them.

### Config
No new environment variables. `NEXT_PUBLIC_SITE_URL` must be the real site URL on Vercel (canonical, sitemap, Open Graph).

## Phase 5: Media (Cloudinary) (2026-12-11)

### Delivered
- **Signed direct uploads:** the admin UI asks `POST /api/admin/media/sign` for a one-use signed ticket, then uploads straight to Cloudinary (avoids the 4.5 MB serverless body limit). The folder (`portfolio/<target>`) and allowed formats are part of the signature, so the browser cannot change them. The API secret never leaves the server.
- **Attach / reorder / edit alt and caption / remove:** `PUT /api/admin/media/images`. New images are looked up on Cloudinary and **size, format, width and height come from Cloudinary, never from the browser**. Only ids in our own folder for that target are accepted. Removing an image deletes it from Cloudinary (best effort).
- **Targets:** project screenshots (max 20), AI Lab images (max 20), profile avatar (1), site social-share image (1, stored as `seo.ogImagePublicId`). Image managers appear on the project / AI experiment edit pages, Profile and Settings.
- **Rules:** JPEG, PNG, WebP, AVIF, GIF only (**SVG excluded**: it can carry script); max 10 MB and 50 megapixels; alt text required (except the social image); no duplicates.
- **Abuse controls:** admin session + Origin + CSRF on every handler, plus the existing `uploadSession` limiter (30 per 10 min per session) that **fails closed** (429 / 503). Cloudinary not configured gives a controlled 503; a Cloudinary outage gives a controlled 502 and saves nothing.
- **Delivery:** `cloudinaryImageUrl()` builds `f_auto,q_auto` URLs and refuses any id or cloud name that could inject paths, transformations or query strings. `next.config.ts` allows `res.cloudinary.com` for `next/image`.
- **CSP:** `connect-src` now also allows `https://api.cloudinary.com` (needed for direct uploads). This applies site-wide; to be reassessed in Phase 10.
- Text edits never touch images (verified), and image edits never touch other fields.

### Verification (run 2026-12-11)
| Check | Result |
|---|---|
| `npm run verify` (tsc, eslint, vitest, build, bundle) | Pass; **26 files, 227 tests**; client JS **192.8 KB gzip (budget 200)** |
| `scripts/verify-admin-flow.mjs --media` on a production build, **real Cloudinary** | **all checks pass**, including: signed upload accepted; **tampered folder rejected by Cloudinary**; never-uploaded id rejected; missing alt rejected; size read from Cloudinary; delivery URL serves the image; removal deletes the asset; temporary draft deleted |
| Cloudinary ping with the supplied credentials | OK |

Local only; **not verified on Vercel**.

### Notes and limitations
- **Bundle:** 192.8 KB is close to the 200 KB budget because `check:bundle` counts admin chunks too. The measurement must be redone on the real homepage chunks in Phase 6 (already agreed).
- **Credentials:** the supplied Cloudinary values are in the gitignored `.env.local` only (not in any tracked file). **They were pasted into the chat, so rotate the API secret in the Cloudinary console before launch** and set the three variables in Vercel (Preview and Production) yourself.
- Only the `Root` environment's cloud name `clz1gp29` was used; no upload preset is needed.
- Orphan risk: an upload that is never attached (browser closed between upload and save) stays in `portfolio/*`. A periodic cleanup is a Phase 10 item.
- Per-item SEO share images are not editable yet (the site-wide image is); per-item pages fall back to it.
- Local test runs exhaust the shared per-account login limiter (10 per 15 min) quickly; I cleared those counters in the local dev database only. The limiter code is unchanged.

### Config required from you
`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` in Vercel (Preview and Production). Already set locally.

## Phase 4: Admin CMS (2026-12-11)

### Delivered
- **Sections** (all under the private admin path, each page calls `requireAdminPage()` itself): Dashboard (draft/published counts), Profile, Projects, **AI Lab** (AiExperiment), Skills, Experience, AI notes, Settings (theme, SEO, 3D scene + nodes, private chatbot limits), Audit log.
- **List pages:** search (regex-escaped, max 100 chars), status filter, server-side pagination (default 20, max 50).
- **Editor:** create (always a DRAFT), edit, **confirmed** publish / unpublish / delete, unsaved-changes warning, field-level validation messages, keyboard and screen-reader friendly (labels, aria-live status, aria-invalid).
- **Draft preview:** read-only page showing only public fields, with a "Draft preview. This is NOT public." banner. No admin notes are shown. (A real public-site preview needs the Phase 6 site.)
- **API** (`/api/admin/content/...`): create, PATCH, DELETE, status, plus profile and settings. Each handler runs `requireAdminApi` itself (session + Origin + CSRF), caps bodies at 100 KB, and returns 401/403/404/409/413/422.
- **Data rules:** strict Zod validation; `status`, `publishedAt`, timestamps and `_id` can never be set through an edit; updates write only changed fields (image fields and the stored OG image id survive); publishing re-validates the whole record; **only drafts can be deleted**; slug conflicts return 409; AI notes reach the chatbot only when published AND `approvedForPublicChat`.
- **Audit log:** every create/update/publish/unpublish/delete/settings change records field NAMES only, never values.
- **Revalidation:** `revalidatePath` for the affected public routes after each change (routes arrive in Phase 6; failures are reported, never fail the write).
- **Security fix found by a test:** `z.url()` accepted `javascript:` URLs (stored XSS risk in future `href`s). The shared URL schema in `db/schemas.ts` now allows http and https only.

### Not in Phase 4 (by design)
- Images and media upload (avatar, screenshots, media, OG image): Phase 5. Editors never touch those fields.
- Contact-message inbox: Phase 9. No public pages: Phase 6.
- Published content is edited in place (changes go live on save); unpublish first if you want to hold changes back.

### Verification (run 2026-12-11)
| Check | Result |
|---|---|
| `npm run verify` (tsc, eslint, vitest, next build, bundle check) | Pass; **23 files, 202 tests**; 186.6 KB gzip (budget 200), no Three.js/R3F |
| New tests | validation unit tests; admin data layer on a real mongod (lifecycle, leakage, pagination, audit); API tests (401/403 on every handler, CSRF, Origin, 422/409/413) |
| `scripts/verify-admin-flow.mjs` against a production `next start` (real `.env.local`, Vercel simulated with `VERCEL=1` and `--ip`) | **52/52 pass** (30 auth checks + 22 CMS checks) |
| Test content left behind | None (the script deletes its draft) |

Local only. **Not verified on Vercel.** Running the full script on a preview (no `--ip`) is the same outstanding Phase 3 gate.

### Config
No new environment variables.

## Phase 3 addendum: `/login` and username + password credentials (2026-12-11)

### Changes
- **`/login`** is now the public sign-in page (`src/app/login/`); the old `/${ADMIN_PATH}/login` page was removed. The dashboard stays at the private `/${ADMIN_PATH}` URL; unauthenticated requests to it (and `requireAdminPage()`) redirect to `/login`. `/login` is `noindex`, `no-store`, absent from `robots.txt` and the sitemap. No registration exists anywhere.
- **Username + password:** login body is `{ username, password }`. Env: `ADMIN_USERNAME` (validated) and `ADMIN_PASSWORD_HASH` (Argon2id). No plaintext password exists in the repo, in env files, or in logs; only a hash. Username is compared in constant time, **Argon2id always runs** (also for a wrong username) and both failures return the identical generic 401, so there is no username oracle. The account limiter keeps a fixed key rather than the supplied username.
- **Production guard:** the placeholder username `admin` is refused (503, no cookie) when `VERCEL_ENV=production`. Previews and local runs are allowed. Replace both values before launch.
- **Security checks unchanged:** Origin validation, CSRF, database-backed sessions, three distributed login limiters, fail-closed IP handling (no change to `client-ip.ts`; no IP bypass). Local `next dev` works because the existing development rule gives a loopback IP; `next start` off Vercel still fails closed (503).
- **Local dev support:** `npm run dev:db` runs a persistent local MongoDB on port 27018 (no Docker, no Atlas; data in gitignored `.dev-data/`). `npm run admin:hash -- --allow-weak` (min 8 chars, warning printed) exists only so the short temporary dev password can be hashed. `.env.local` (gitignored) was created with the dev credentials (hash only) and fresh random secrets.
- **Bug fixed:** the hash CLI hashed Windows PowerShell's byte-order mark together with piped passwords (hash then never matched). It now strips a leading BOM; a regression test covers it.

### Verification
| Check | Result |
|---|---|
| `tsc`, `eslint` | Pass, no warnings |
| `vitest` | 20 files, **157 tests pass** |
| `next build`, bundle check | Pass, 181.8 KB gzip, no Three.js/R3F |
| `scripts/verify-admin-flow.mjs` against a production build using the real `.env.local` credentials (Vercel simulated with `VERCEL=1` and a header the script sets) | **30/30 pass** |
| Same script against the already-running `next dev` server on :3000 (started before `.env.local` existed) | login, cookie, API and CSRF checks pass; the 3 dashboard checks fail with 404 because that server evaluated `next.config.ts` before `ADMIN_PATH` existed. **It must be restarted.** I confirmed a fresh build reads `.env.local` and registers the rewrite. |

### Remaining Vercel verification
Unchanged and still required before relying on this in production: (1) Phase 2 client-IP check on a preview (`/api/diag/client-ip` with `DIAG_TOKEN`); (2) `ADMIN_USERNAME=<user> ADMIN_PASSWORD=<pw> node scripts/verify-admin-flow.mjs https://<preview> <ADMIN_PATH>` (no `--ip`; add `PROTECTION_BYPASS` if Deployment Protection is on). Do not use the temporary `Admin@12345` password on a publicly reachable preview; set a strong password hash there.

## Phase 3: Admin authentication and routing

Started on your instruction "start Phase 3" while the Vercel client-IP results were still outstanding. Login rate limiting is per-IP and depends on that header behaviour, so **that verification remains a gate for relying on it in production** (the limiter fails closed if the IP is missing).

### Delivered
- **Admin URL:** stable internal route `/admin-console` + `next.config` `beforeFiles` rewrite from `/${ADMIN_PATH}/:path*` (build-time; changing it needs a redeploy; Vercel builds fail if `ADMIN_PATH` is invalid). Admin APIs at `/api/admin/*`. `ADMIN_PATH` never appears in navigation, metadata, `robots.txt` or sitemap (checked).
- **`proxy.ts` (Next 16):** routing and preliminary checks only, via the pure, tested `decideProxy`: direct `/admin-console*` returns 404; private URL without a session cookie redirects to login (login page stays public); `/api/admin/*` without a cookie is 401 (except login); cross-origin mutating requests are 403; admin responses get `X-Robots-Tag: noindex` and `no-store`. It checks cookie *presence* only.
- **Independent authorization:** `requireAdminPage()` (pages/layouts, redirect), `requireAdminAction()` (server actions, throws), `requireAdminApi(request)` (route handlers; for mutating methods also Origin validation and CSRF token). All fail closed, including when the session store is down. The protected layout and the dashboard page each check separately (layouts do not re-run on client navigation).
- **Auth:** single admin; Argon2id (`@node-rs/argon2`, 64 MiB / t=3 / p=1) against `ADMIN_PASSWORD_HASH`; `jose` HS256 tokens (alg, issuer, audience, subject and jti pinned); **database-backed sessions** (jti in `adminSessions`; expiry enforced in code, TTL only cleans up); fresh session id on every login; logout and revoke-all delete records so old cookies stop working immediately. No registration or admin-creation endpoint exists.
- **Cookie:** `__Host-admin_session` in production (plain `admin_session` in development), HttpOnly, Secure in production, `SameSite=Lax`, `Path=/`, 8 h `Max-Age`, no `Domain`.
- **CSRF:** Origin validation on all state-changing requests (login included) plus a per-session CSRF token (HMAC derived from the session id, so it survives refresh and dies with the session) required in `x-csrf-token` on authenticated mutating calls.
- **Login hardening:** order is Origin check, then three distributed limiters (IP short window, IP long window, account), then body validation, then Argon2id. Wrong password gives a generic 401. Any limiter/store/config/IP failure gives a controlled 503 and no cookie. The password and hash never appear in responses, logs or audit entries.
- **Audit log:** `login`, `login_failed`, `logout`, `revoke_sessions` written with an HMAC IP hash. A logging failure is reported to monitoring and does not break the action.
- **UI:** minimal accessible login page and dashboard (sign out, revoke all sessions with confirmation). No content CMS yet (Phase 4).
- **Tooling:** `npm run admin:hash` (hidden prompt, twice; or piped) prints the hash plus the `\$`-escaped `.env.local` form; `scripts/verify-admin-flow.mjs` runs the end-to-end checks against any base URL (local or a Vercel preview).
- **Phase 2 change:** removed `csrfHash` from the `AdminSession` schema (CSRF tokens are derived, not stored); two Phase 2 tests updated accordingly.

### Verification (run 2026-12-11)
| Check | Result |
|---|---|
| `tsc --noEmit` | Pass |
| `eslint .` | Pass |
| `vitest run` | 18 files, **145 tests pass** (56 new for Phase 3) |
| `next build` + `check:bundle` | Pass; 181.7 KB gzip, no Three.js/R3F |
| **End-to-end against a real production build** (`next build` + `next start`, real MongoDB, real Argon2id hash) | **29/29 checks pass** with `scripts/verify-admin-flow.mjs` |

End-to-end checks cover: private URL login page reachable unauthenticated; direct `/admin-console` and `/admin-console/login` are 404; dashboard redirects to login unauthenticated; admin API 401 without cookie; wrong password generic 401; login without/with foreign Origin 403; correct login 200 with HttpOnly, SameSite=Lax, Path=/, Max-Age, no Domain; authenticated dashboard renders; refresh keeps session; admin API receives the cookie (Path=/ across UI and API paths); logout without CSRF or from foreign Origin 403; logout with CSRF 200 and cookie cleared; the old cookie is rejected on both page and API afterwards; the public site, `robots.txt` and sitemap never mention the private path.

Unit/integration tests (real MongoDB) cover: Argon2id hash and verify, malformed hash reported as config error (503) not mismatch, JWT tampering/wrong secret/expiry/`alg:none`/wrong algorithm/issuer/audience/subject/short jti, session create/verify/revoke/revoke-all, expiry enforced independent of TTL sweep, store failure fails closed, cookie attributes (production vs development), Origin and CSRF logic (including another session's token), every Proxy decision, rate limiting of login (429 with `Retry-After`), 503 when IP unknown, 503 when MongoDB is unreachable, 503 for missing/malformed `ADMIN_PASSWORD_HASH`, no secrets or password in any response.

### Known limitations
- **Not yet tested on a Vercel deployment.** Local runs simulate Vercel with `VERCEL=1` and a header the script sets itself. Still to confirm on a preview: the Proxy/rewrite order behaves as locally, the cookie works on the preview domain, and the real client-IP headers (the Phase 2 outstanding item). Run `ADMIN_PASSWORD=... node scripts/verify-admin-flow.mjs https://<preview> <ADMIN_PATH>` (add `PROTECTION_BYPASS=...` if Vercel Deployment Protection is on, and do NOT pass `--ip`).
- **Account limiter lockout:** the per-account limit (10 / 15 min) counts attempts, so an attacker using many IPs could temporarily block the admin from signing in. Per-IP limits make this expensive; accepted for a single-admin site.
- Fixed-window limiter burst (up to 2x at a window edge), as in Phase 2.
- Malformed login requests also consume rate-limit budget.
- Argon2id verification costs ~64 MiB and about 0.1 s per attempt; bounded by the login limiters.
- `lastSeenAt` is updated at most every 5 minutes (informational only). Sessions have an absolute 8 h lifetime with no sliding renewal.
- No admin password change flow: rotate by generating a new hash with `npm run admin:hash`, updating `ADMIN_PASSWORD_HASH`, redeploying, and revoking sessions.
- The 404 for the internal route is a rewrite to `/404`; it renders the normal not-found page with status 404.
- In `.env.local` the hash's `$` characters must be escaped as `\$` (verified: unescaped values are mangled by Next's env expansion). The Vercel dashboard takes the unescaped hash.
- Playwright browser-level tests (real cookie jar, UI flow) are Phase 10; this phase verified the HTTP layer with scripts and unit tests.

### Configuration required from you
- `.env.local` / Vercel env: `MONGODB_URI`, `MONGODB_DB`, `SESSION_SECRET` (32+), `IP_HASH_SECRET` (32+), `ADMIN_PATH` (8-64 of a-z 0-9 -, not guessable), `ADMIN_PASSWORD_HASH` (from `npm run admin:hash`), `NEXT_PUBLIC_SITE_URL`. `ADMIN_PATH` must be set at **build** time on Vercel.
- Then on a preview: run the Phase 2 IP check and the admin-flow script above, and send me the output.

## Phase 2: Data layer and MongoDB rate limiter

### Delivered
- **Native `mongodb` driver + Zod** (no Mongoose). `src/lib/db/schemas.ts` defines all 11 collections: Profile, Project, Skill, Experience, AiExperiment, Settings, AINote, AdminSession, AuditLog, ContactMessage, UsageCounter. Each public model has a `*PublicShape` (the only fields visitors/chatbot may see) and a full doc schema adding private fields.
- `src/lib/db/client.ts`: one cached `MongoClient` per instance via `globalThis` (survives HMR), pool max 5, 5 s selection/connect timeouts, `attachDatabasePool` on Vercel, failed connections are not cached.
- `src/lib/db/indexes.ts`: creates all 11 collections and indexes idempotently. Unique slugs, `{status,order}`, `{status,featured,order}`, text indexes (projects, AI experiments, notes), unique `jti` and `confirmJti` (partial), audit/message date indexes. **TTL indexes exist only on `adminSessions` and `usageCounters`.**
- **Published-only data access layer** `src/lib/data/public.ts`: every query filters `status: "published"`; notes also require `approvedForPublicChat: true`; projections are derived from public shapes; results are re-parsed through public Zod schemas; pagination clamped (max 50); slugs validated. There is no accessor for sessions, audit logs, contact messages or counters.
- **ESLint import boundaries** (`eslint.config.mjs`): public pages/APIs/chatbot cannot import `**/db/*` or `data/admin*`; admin code cannot import raw DB; Three.js/R3F only in `src/components/scene/**`. Verified by tests that lint virtual files.
- **Seed** (`npm run db:setup -- --seed`): four placeholder starter projects (`starter-project-1..4`) as **unpublished drafts**, draft Profile, Settings with six scene nodes. Idempotent (`$setOnInsert`), never overwrites admin edits, and `assertDraft` refuses published content. Titles are placeholders because the original project list was not available to me.
- **MongoDB rate limiter** (`src/lib/rate-limit/`): one atomic `updateOne({_id, count:{$lte: limit-amount}}, {$inc, $setOnInsert}, {upsert:true})` per check; duplicate-key (E11000) means exhausted, retried once to cover the first-insert race. Fixed windows keyed by `HMAC(identifier)` and window index; `expireAt` set past window end. Policies for login (short IP, long IP, per account), AI chat per IP, contact, upload per session; `consumeDailyBudget` for AI daily budgets. Results map to 429 / controlled 503 with `Retry-After` via `rateLimitResponse`.
- **No in-memory limiter exists in the codebase.** `MongoCounterStore` is the only `CounterStore`. Any store error, missing config, or unknown client IP produces a denial ("unavailable"), never an allow.
- `/api/diag/client-ip` + `scripts/verify-client-ip.mjs`: deployment check for IP header behaviour. Returns 404 unless `DIAG_TOKEN` is set and the `x-diag-token` header matches.
- `scripts/db-setup.ts` (`npm run db:setup`): runs under Node type stripping (`--conditions=react-server`, `--env-file=.env.local`).

### Verification (run 2026-12-11)
| Check | Result |
|---|---|
| `tsc --noEmit` | Pass |
| `eslint .` | Pass |
| `vitest run` | 13 files, **89 tests pass**, against a real `mongod` (mongodb-memory-server) |
| `next build` | Pass; `/api/diag/client-ip` dynamic, other routes static |
| `check:bundle` | 180.3 KB gzip, no Three.js/R3F |

Test coverage highlights (all on real MongoDB):
- **Concurrency:** 300 parallel requests on one key allow exactly 25 and the stored count is 25; 400 requests across 4 independent clients allow exactly 40; 200 parallel through `checkRateLimit` allow exactly the policy limit.
- **Duplicate key / first-insert race:** 50 simultaneous first requests with limit 50 are all allowed (5 rounds); exhausted keys deny without throwing or incrementing; limit 1 allows exactly one.
- **Budgets:** amounts only consumed when fully fitting; amount larger than the limit creates no document.
- **Window expiry:** new window allows again, old window stays denied, Retry-After correct, UTC day rollover for budgets. `expireAt` is stored past the window end and a TTL index exists.
- **Database failure:** unreachable MongoDB (real client) and a store that never resolves both end in "unavailable" within bounded time; missing secret, missing URI (production-like) and unknown client IP all deny.
- **Fail-closed/no in-memory:** source scan finds no Map/Set/cache in the limiter; every `catch` in the limiter returns an `unavailable` denial; one `CounterStore` implementation.
- **Client IP:** spoofed `x-forwarded-for` cannot change the limited identity (with `VERCEL=1`).
- **Leakage:** database seeded with published records carrying private sentinels, drafts, unapproved/unpublished notes, and records in sessions/audit/contact/counter collections. Every public function's output is scanned for sentinels, forbidden keys (`adminNotes`, `status`, `chat`, `email`, `_id`, ...), and drafts. The public module's export list is pinned so new exports need review. Settings never expose private chat limits.
- **Seed:** 4 projects, all drafts; nothing public after seeding; idempotent; admin edits and publication preserved.
- **Connection reuse:** same client across calls, failed connect not cached, next call succeeds.
- **Also run by hand:** `db:setup --seed` against a real mongod (twice, idempotent), then a production `next start` page that called the public DAL and the limiter against that database: 0 published projects, 6 scene nodes, null profile, contact limiter allowed 5 then denied; `/api/diag/client-ip` returned 404 without a token.

### Known limitations
- **Vercel IP header behaviour is NOT yet verified on a real deployment.** The Vercel CLI here has an invalid token, and I did not deploy. Until you run the check below, treat the IP logic as unit-tested only. Fail-closed behaviour limits the risk: if headers are missing, limiters deny.
- Fixed windows allow up to 2x bursts across a boundary (login adds a long window).
- Each limited request costs one small MongoDB write and adds one round trip; on Atlas M0 this is fine at portfolio scale.
- TTL sweeps run about once a minute, so expired counters can linger; correctness relies on the window index in the key, not on deletion. Real TTL deletion is not exercised in tests (the index definition and `expireAt` values are).
- Atlas M0 has no Cloud Backup (see Phase 10 backup docs).
- The original list of four starter projects was not available; placeholders are used.
- `lib/data/admin.ts` does not exist yet (Phase 4); the ESLint boundary for it is already in place.
- Scripts rely on Node >= 22.18 type stripping; they import `.ts` paths (enabled via `allowImportingTsExtensions`).
- `AUDIT_ACTIONS` / `AUDIT_ENTITIES` lists will likely grow in Phase 4.

### Required from you: verify client IPs on a Vercel preview
1. Deploy a preview (`vercel` after `vercel login`), with `DIAG_TOKEN` set to 24+ random characters in the preview environment.
2. Run `node scripts/verify-client-ip.mjs https://<preview-url> <DIAG_TOKEN>`. It sends a normal request and one with spoofed `x-vercel-forwarded-for`, `x-forwarded-for` and `x-real-ip`, and checks that the derived IP is unchanged and not the spoofed value. Confirm the derived IP is your real public IP.
3. Remove `DIAG_TOKEN` from the environment afterwards (the route then returns 404). If the script fails, tell me before Phase 3.
Also needed: a real Atlas dev database (`MONGODB_URI`, `MONGODB_DB`) in `.env.local`, then `npm run db:setup -- --seed`.

## Phase 1: Foundation

### Delivered
- Next.js 16.5.1 (Turbopack), React 19.3, TypeScript 5.9 strict (`noUncheckedIndexedAccess`), ESLint 10 via CLI, Vitest.
- `src/lib/env.ts`: lazy, Zod-validated, `server-only` env schema. Errors list variable names only. Validates Argon2id hash prefix, secret length, and `ADMIN_PATH` shape/reserved words.
- `src/lib/client-ip.ts`: trusted client IP detection. On Vercel uses only `x-vercel-forwarded-for` / `x-real-ip`; never reads `x-forwarded-for`; fixed loopback in development; returns `null` elsewhere so security limiters can fail closed.
- `src/lib/security-headers.ts` + `next.config.ts`: CSP, HSTS, nosniff, frame denial, Referrer-Policy, Permissions-Policy, COOP; `X-Powered-By` removed.
- `src/lib/monitoring.ts`: generic wrapper (`log`, `captureException`, `setMonitoringSink`) with PII/secret redaction; Sentry-ready.
- `src/proxy.ts`: Next 16 Proxy, pass-through skeleton (routing/preliminary checks only; `requireAdmin()` is the authority, added in Phase 3).
- App shell: root layout (skip link, light/dark via `prefers-color-scheme`, reduced-motion CSS), placeholder home, custom `not-found`, `error`, `global-error`, `/api/health`, `robots.txt`, `sitemap.xml`.
- ESLint rule forbidding `three` / `@react-three/*` imports outside `src/components/scene/**`.
- `scripts/check-bundle.mjs`: post-build guard that fails if Three.js/R3F markers appear in client chunks (Phase 1) and enforces a gzip budget.
- `.env.example`, `.gitignore`.

### Verification (run 2026-12-11)
| Check | Result |
|---|---|
| `tsc --noEmit` | Pass |
| `eslint .` | Pass, 0 errors / 0 warnings |
| `vitest run` | 4 files, 18 tests pass (client IP, env validation, monitoring redaction, security headers) |
| `next build` | Pass; all routes static, Proxy registered |
| `npm run check:bundle` | Pass: 180.3 KB gzip total client JS (budget 200 KB), no Three.js/R3F |
| Running prod server (`next start`) | `/` 200, `/api/health` 200, unknown path 404 (custom page), `/robots.txt` 200, `/sitemap.xml` 200; all security headers present; no `X-Powered-By`; no 3D markers in HTML |

Run everything with `npm run verify`.

### Known limitations
- **CSP allows `'unsafe-inline'` scripts.** Next.js inline bootstrap scripts require it unless every page is dynamically rendered with a per-request nonce, which conflicts with the static-rendering performance plan. Revisit in Phase 10.
- **Bundle baseline is already ~180 KB gzip** because the script sums every client chunk (including polyfill chunks browsers do not load). The budget is a regression tripwire for now; Phase 6/7 should switch it to measure only chunks referenced by the home page's HTML, and narrow the 3D check to "not in initial chunks".
- `proxy.ts` does nothing yet; the admin rewrite and its Vercel-preview verification are Phase 3.
- No MongoDB code, limiter, or auth yet (Phase 2/3). The "no in-memory limiter in production" and concurrency/duplicate-key/expiry/DB-failure tests belong to Phase 2.
- Error boundaries log to the console on the client; a real monitoring SDK is not wired (by design).
- Not yet tested on Vercel itself (the Vercel header behaviour of `client-ip.ts` is covered by unit tests only).
- Windows note: files must be UTF-8 without BOM (a BOM broke `tsconfig.json` once; fixed).

### Configuration required from you
- Create a `.env.local` from `.env.example` (not needed to run Phase 1 pages, needed from Phase 2).
- Create a MongoDB Atlas cluster (a separate dev database is recommended) and obtain `MONGODB_URI`.
- Generate `SESSION_SECRET` and `IP_HASH_SECRET` (32+ chars each) and choose an `ADMIN_PATH`.
- Cloudinary and Gemini credentials are only needed from Phases 5 and 8.

## Interactive 3D upgrade (requested after Phase 10 local items)

- Home page: a particle field (custom shader) that changes shape per section, avoids the pointer, ripples on click and spins when dragged; 3D tilt on project cards; an on/off button remembered in the browser.
- **Changed rule:** the home page now loads Three.js, but only lazily after the page is idle. It does not start with no WebGL, and waits for the visitor with reduced motion, data saver or a low-end device. `/projects` and `/ai-lab` still load no 3D.
- Universe: drag to look around (double-click resets), orbit rings, pulses along the links.
- Fixed: unmounting a canvas was reported as a lost graphics context.
- Agent skills `three-best-practices` and `r3f-best-practices` (emalorenzo/three-agent-skills) are installed in `.claude/skills/`.
- Not checked: frame rate on real phones and integrated GPUs (tests use desktop Chrome).

