# PROJECT_STATUS

Architecture: v4 (Next.js 16 on Vercel, MongoDB Atlas native driver + Zod, Cloudinary, Gemini via Vercel AI SDK; no Redis, no Docker, no separate backend, no GSAP, no Mongoose).

## Phase checklist

| # | Phase | Status |
|---|---|---|
| 1 | Foundation | Done, approved |
| 2 | Data layer and MongoDB limiter | **Done except Vercel IP check (needs you), awaiting approval** |
| 3 | Admin auth and routing | Not started |
| 4 | Admin CMS (incl. AI Lab) | Not started |
| 5 | Media (Cloudinary) | Not started |
| 6 | Public 2D site | Not started |
| 7 | 3D Digital Universe | Not started |
| 8 | AI chatbot | Not started |
| 9 | Contact flow | Not started |
| 10 | Hardening and launch | Not started |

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
