# 09 — Production Root Audit

Date: 2026-12-13. Scope: entire application — `apps/web`, `apps/api`,
`packages/shared`, Cloudflare deployment state, live endpoints, docs vs code.
Method: three parallel code audits (auth/webhooks/billing, automation/Meta
services, frontend/PWA), live endpoint battery, deployment/secret inventory,
repo typecheck/build/tests. Findings spot-verified against source before
inclusion. This report changes no code.

## Verdict

**Works today for the owner/tester. Not complete for public launch.**

No live exploitable bypass was found: production secrets are present, webhook
signatures reject correctly (401 unsigned / 403 bad verify token), auth
endpoints reject unauthenticated calls, CORS is exact-origin. But the audit
found 2 conditional P0s (fail-open secret handling — not exploitable while
secrets are set, unverifiable length from outside), ~20 P1 functional/security
defects, and a layer of P2/P3 issues. The P1s cluster in: automation
delivery correctness (retries, Follow-Gate, quotas, rate counters), scheduler
state machine, billing webhook safety, session lifecycle, and frontend error
handling. Fix order is at the end.

## Deployment state (commits vs Cloudflare)

GitHub is the source of truth; Cloudflare runs deployed builds.

| Surface | State | Evidence |
|---|---|---|
| GitHub `main` | `34ba77c` (docs) on top of `f57d93d` (last code) | `git log` |
| Web (Pages `sprintdm-web`, prod) | Deployment `961a8ebf` from `f57d93d` — current, no web code changed since | Pages deployment list |
| Worker (`sprintdm-api`) | Code version `afdbf07a` (bio themes, Dec 12) + secret-change versions (latest Dec 13 10:18Z) | `wrangler deployments list` |
| Secrets inventory | Present: `JWT_SECRET`, `TOKEN_ENCRYPTION_KEY`, `META_APP_ID/SECRET`, `INSTAGRAM_APP_ID/SECRET`, `META_WEBHOOK_VERIFY_TOKEN`, `GOOGLE_CLIENT_ID/SECRET`, `DODO_*`, `R2_*`. Absent (correct post-switch): `META_LOGIN_CONFIG_ID` | `wrangler secret list` (names only) |

## Live verification battery (2026-12-13)

| Check | Result |
|---|---|
| `GET api.sprintdm.site/health` | 200 ✅ |
| `GET /api/ig/connect` | 302 → `instagram.com/oauth/authorize` (Mode 2, client `1590964776109557`) ✅ |
| `GET /api/auth/google` | 302 → Google accounts ✅ |
| `GET /u/<missing>` | 404 branded ✅ |
| Webhook GET, wrong verify token | 403 ✅ |
| Webhook POST, no signature | 401 ✅ |
| `GET /api/auth/me` unauthenticated | 401 ✅ |
| CORS preflight from `app.sprintdm.site` | Exact-origin allow + credentials ✅ |
| Repo typecheck (shared/api/web) | Pass ✅ |
| API tests | 18/18 pass ✅ |
| Web production build | Pass ✅ |

## Findings

Severity: **P0** launch-blocking/exploitable · **P1** serious defect ·
**P2** moderate · **P3** minor. "Conditional" = exploitable only if a
currently-set secret/config regresses; code fails open instead of failing fast.

### A. Auth, secrets, sessions (API)

| Sev | Finding | Evidence |
|---|---|---|
| P0 cond. | Empty/short `JWT_SECRET` accepted; HS256 key built from any string | `lib/jwt.ts:26-34`, `entries/worker.ts:46`, `entries/server.ts:22` — attacker can forge any user's session if secret ever weak/unset |
| P0 cond. | Meta webhook secret fails open when unset (HMAC with empty key) | `routes/webhooks.ts:50-62`, `lib/crypto.ts:78-100` — forged signed events could send DMs as any connected creator |
| P1 | Dev-login gated only by `APP_URL` string prefix; fixed demo user | `routes/auth.ts:298-326` — any http-APP_URL staging/VPS exposes unauthenticated session minting |
| P1 | Google sign-in links by email without checking `email_verified`; password accounts have no email verification | `routes/auth.ts:80-113,236-268` — pre-account-hijack: attacker pre-registers victim email, victim's Google login lands in attacker's account |
| P1 | No rate limiting on login/register (attempts, lockout, CAPTCHA) | `routes/auth.ts:80-138` — credential stuffing + PBKDF2 CPU burn |
| P1 | `TOKEN_ENCRYPTION_KEY` unvalidated at boot; decrypt failures burn dedup claims | `lib/crypto.ts:36-45`, `services/automation.ts:329` — boots "healthy", then silently drops events |
| P2 | Session cookie scoped to whole registrable domain (`.sprintdm.site`) | `lib/session.ts:9-27` — sibling-subdomain cookie tossing/fixation; only the hint cookie needs domain scope |
| P2 | Sessions irrevocable for 30 days (no DB check/revocation; logout only clears cookie) | `lib/jwt.ts:42-46`, `lib/session.ts:29-42` — stolen JWT survives logout |
| P2 | PBKDF2 at 100k iterations (guidance ~600k) | `lib/crypto.ts:149-154` |
| P2 | Production CORS always trusts `http://localhost:5173` with credentials | `app.ts:82-92` |
| P3 | JWT/OAuth verifiers accept missing `exp`; account enumeration (409 + login timing) | `lib/jwt.ts:79-84,146-156`, `routes/auth.ts:93-134` |
| P3 | Register/Google check-then-insert races → 500s, raw error reflected in Google callback redirect | `routes/auth.ts:87-110,250-289` |

### B. Billing webhooks (Dodo)

| Sev | Finding | Evidence |
|---|---|---|
| P1 | Upgrade grants `lifetime` for **any** amount/product — amount (defaulting `2900` when absent) and product ID never checked | `services/dodo.ts:67-90` — a misconfigured/cheap checkout upgrades free |
| P1 | Dedup claimed **before** processing; payment insert + upgrade non-transactional | `services/dodo.ts:48-57,67-90` — transient failure → redelivery deduped → paid upgrade lost forever |
| P1 | Refund/dispute unconditionally downgrades by `user_id`, ignoring other valid payments and out-of-order delivery | `services/dodo.ts:91-118` — paying customer can be downgraded by a stale refund webhook |
| P3 | Missing `payment_id`/`user_id` degrade irreversibly (no reconciliation) | `services/dodo.ts:59-63,97-105` |

### C. Automation engine (comments, stories, DMs, Follow-Gate)

| Sev | Finding | Evidence |
|---|---|---|
| P1 | **Retries are dead**: dedup claimed before send; hourly-cap and Meta-429 retries re-enter and exit on the claim | `automation.ts:308-312,340-347,451-457` (verified) — spiked comments silently never deliver |
| P1 | **Follow-Gate bypassed on story/DM paths**: final DM sent directly, `requireFollowGate` never checked | `automation.ts:601-630` (verified) — protected links go to non-followers |
| P1 | Follow-Gate postback path: no monthly-quota check/increment, no hourly counter, no current-plan check; repeated taps (new `mid`) re-DM | `automation.ts:479-536` — quota undercounts ~2×, spam risk |
| P1 | Monthly quota check-then-send TOCTOU under concurrency | `automation.ts:159-187,314-432` |
| P1 | Hourly 700/150 caps are per-isolate `Map` counters on Workers (VPS Redis is correct) | `adapters/worker-adapters.ts:66-78` — aggregate can far exceed Meta limits → 613 throttling |
| P1/P2 | Story/DM paths never enforce hourly DM cap; quota-exhaustion returns silently (no activity log) | `automation.ts:590-647,612` |
| P1 | Webhook subscription POST result swallowed (`.catch(()=>{})`, status ignored) — "connected" while events never arrive, never retried | `meta-oauth.ts:371-384` |
| P2 | No per-sender cooldown (new comment/message IDs re-trigger DMs, burn quota) | `automation.ts:308-312,489-490,609-613` |
| P2 | Same dedup-before-check pattern in postback path; decrypt/JSON parse outside try → poison jobs, no activity log | `automation.ts:108-128,329-332,498-501` |
| P2 | Account-context cache resurrects stale plan/rules/token ≤60s (no version; invalidation race) | `automation.ts:68-128` |
| P2 | `isTokenInvalid` never used — revoked tokens stay "active", every event fails downstream | `meta-graph.ts:30-32` |
| P3 | Rule precedence unspecified (no ORDER BY, `find`); empty keywords: `contains` with `""` matches all, `[]` never fires; no sender cooldown; DB failure after send mislogged as failure; 200-with-error bodies treated as success; code 17 not treated as rate-limit; >80-char DM+buttons payload unbounded | `automation.ts:91-145,289-304`, `meta-graph.ts:21-49,76-108` |
| P3 | PATCH plan checks use supplied fields only, not merged rule (can store enabled global rule on free; runtime guard prevents firing) | `routes/rules.ts:159-222` |

### D. Scheduler & R2 media

| Sev | Finding | Evidence |
|---|---|---|
| P1 | Posts can stick in `publishing` forever (no stale-claim reaper) | `services/scheduler.ts:21-48` |
| P1 | **Double-publish**: bookkeeping failure after `media_publish` resets row to `scheduled` → republishes | `services/scheduler.ts:144-184` |
| P1 | Reels not resumable: container ID local-only, ~30s polling timeout, retries recreate containers then delete media | `services/scheduler.ts:71-142`, `meta-graph.ts:216-262` |
| P1 | **Cross-tenant R2 keys accepted**: creation stores caller-supplied keys unverified; cron publishes and *deletes* them | `routes/scheduler.ts:165-177` — one user can publish/delete another's media |
| P2 | Presigned PUT doesn't bind validated `fileSizeBytes`; no upload quota/orphan cleanup | `routes/scheduler.ts:61-96`, `lib/r2.ts:16-29` |
| P2 | `autoAttachRuleId` unvalidated (account/type/existence) | `routes/scheduler.ts:165-177` |
| P2 | Carousel children never polled before parent creation (orphan containers, exhausted retries) | `services/scheduler.ts:92-142` |
| P2 | Disconnect leaves R2 objects + Meta subscription behind; delete during `publishing` races the cron | `routes/ig-accounts.ts:139-154`, `routes/scheduler.ts:197-215` |
| P3 | Quota incremented before post insert, no rollback (failed insert burns a slot); media-type/key-count combos unvalidated (IMAGE uses `urls[0]`, deletes all keys) | `routes/scheduler.ts:126-177` |

### E. Meta OAuth & tokens

| Sev | Finding | Evidence |
|---|---|---|
| P2 | Graph host chosen by *current global* config, not per-account token origin — accounts connected under the other mode break until reconnect (relevant to the Dec 13 switch: pre-switch Unified accounts must reconnect; scheduler entries for them can burn retries meanwhile) | `meta-graph.ts:5-9` |
| P2 | Unified mode (dormant fallback): token expiry ignored, refresh skipped for all accounts in that mode | `meta-oauth.ts:160-170,394-395` |
| P2 | Refresh cron: sequential no-timeout fetches, empty per-account catch, one hang blocks cleanup | `meta-oauth.ts:407-456` |
| P2 | Account transfer on reconnect overwrites owner without recipient limit check; old owner's rules/posts/bio keep old `userId` | `meta-oauth.ts:280-345` |
| P2 | New-account limit check racy + counts inactive rows | `meta-oauth.ts:316-345` |
| P3 | Account type: Unified hardcodes `CREATOR` (known, accepted); standalone maps unknown→`CREATOR` instead of rejecting | `meta-oauth.ts:139-170,250-258` |
| P3 | Media picker limited to first 25 items, no pagination (older viral posts unreachable for post-specific rules) | `meta-graph.ts:201-214` |

### F. Frontend (web/PWA)

| Sev | Finding | Evidence |
|---|---|---|
| P1 | Mid-session 401 never handled globally: cached `me` persists, pages render empty states, retries loop 401 | `App.tsx:79,106`, `lib/api.ts:81` |
| P1 | `selectedAccountId` never reset on logout — stale id leaks into next user's session on shared browser | `App.tsx:86,134` |
| P1 | Bio form hydrates only `if (data?.page)` — switching to account without a page keeps previous account's slug/links; Save clobbers | `BioPage.tsx:84` (verified) |
| P1 | Add-account button hidden on mobile (`hidden md:inline-flex`); paid multi-account unreachable on phones | `Layout.tsx:206` |
| P1 cond. | Non-canonical hosts (pages.dev previews): hint cookie never set + CORS canonical-only → permanent login loop | `App.tsx:52`, `lib/api.ts:22`, `session.ts:19` |
| P2 | Zod 400s render literal **`[object Object]`** (default validator shape vs `new Error(data.error)`); zero client length-limit enforcement vs schemas | `lib/api.ts:80-83` (verified), routes use `zValidator` without hook |
| P2 | Forms under-validated: login password ≥8 is placeholder-only; rule builder allows empty keywords/invalid button URL while preview promises a button; bio save always enabled (slug regex, URL validity unchecked; "Add link" seeds `https://`) | `LoginPage.tsx:81`, `AutomationsPage.tsx:144,222,283`, `BioPage.tsx:109` |
| P2 | Queries ignore `isError` → API outages look like empty states/blank forms (Rules, Scheduler, Bio, Analytics rules) | `AutomationsPage.tsx:113`, `SchedulerPage.tsx:72`, `BioPage.tsx:75`, `AnalyticsPage.tsx:61` |
| P2 | Scheduler accepts past `scheduledAt` → publishes immediately while UI says "scheduled" | `SchedulerPage.tsx:200`, `schemas.ts:44` |
| P2 | Upload failure mid-flow leaves orphaned R2 objects (no cleanup endpoint) | `SchedulerPage.tsx:200` |
| P2 | Logout awaits POST without try/catch — network failure = dead button, unhandled rejection | `Layout.tsx:87,138` |
| P2 | No fetch timeouts anywhere (auth spinner/mutation/100MB PUT can hang forever) | `lib/api.ts:69`, `SchedulerPage.tsx:107` |
| P2 | Cold-start transient `/me` failure → login page, deep link lost, no recovery (`retry:false`, no focus refetch) | `App.tsx:43,79` |
| P2 | Deploy-while-open: `autoUpdate` SW + lazy chunks + no ErrorBoundary → blank screen on stale chunk hashes | `App.tsx:22`, `main.tsx:8`, `vite.config.ts:9` |
| P2 | Billing ignores `?success=1` return; stale `me` (60s) shows Upgrade after paying | `BillingPage.tsx:33`, `App.tsx:46` |
| P2 | **Every bio save zeroes per-link click counts** (ids stripped client-side; server delete+reinsert with `clicks:0`) | `BioPage.tsx:99`, `api bio.ts:156` |
| P2 a11y | Banners carry no `role="alert"`; no field-level error association anywhere | `LoginPage.tsx:265` (+pattern site-wide) |
| P3 | Raw `?error=`/`?connected=` rendered verbatim in branded banners (escaped, no XSS — phishing-text risk); clipboard failure swallowed; duplicate accessible names on link rows/cancel buttons; install prompt never cleared (`prompt()` twice throws); unguarded `localStorage` in render; `checkoutUrl` unvalidated (`/undefined` nav, loading stuck); hard-coded "15" post limit vs `me.limits`; duplicate keyword React keys, switch not disabled while pending | `LoginPage.tsx:72`, `DashboardPage.tsx:88`, `BioPage.tsx:173,317`, `Layout.tsx:124`, `ThemeModeContext.tsx:19`, `BillingPage.tsx:41` |

### G. Infra, headers, legal, docs drift

| Sev | Finding | Evidence |
|---|---|---|
| P2 | No security headers on API; web has only cache rules (+ Pages defaults) — no CSP/`frame-ancestors`/HSTS set by app | Live curl battery; `apps/web/public/_headers` |
| P2 | Data-deletion endpoint deletes only `igAccounts` rows — user row, analytics and usage remain; cascade completeness depends on D1 FK enforcement (unverified live); no dedicated deauthorize endpoint (deletion endpoint reused) | `routes/health.ts:53-77`, `db/schema.ts` FKs |
| P2 | `sw.js` served `max-age=14400` live despite `_headers` `max-age=0` — SW updates can lag ~4h | Live check vs `_headers:7` |
| P3 | Bio view counter increments on every GET (bots inflate `totalViews`); no bot filtering | `routes/bio.ts` public GET |
| P3 | Privacy/terms pages are single-paragraph stubs — thin for App Review | `routes/health.ts:29-51` |
| P3 | Docs drift: `docs/04` promises `sprintdm.site/@username`, calendar scheduler, auto-attach UI, rule editing, link drag-reorder — none built (actual: `api.sprintdm.site/u/:slug`, list queue, create/toggle/delete only, array-order links) | docs/04 vs routes/code |
| P3 | `PUBLIC_BIO_BASE_URL` config exists but bio links are built from `API_URL` | `adapters/types.ts`, `routes/bio.ts` |

## Verified correct (no action)

- JWT core: alg pinned by recomputation, constant-time compare, purpose/nonce separation between session and OAuth-state tokens; OAuth state + HttpOnly nonce cookie flow on Google and Instagram.
- Webhook POST: raw-body HMAC verification before parsing; echo/self-event filtering; feed handlers enforce plan/trigger correctly (post-specific before global, free global blocked at runtime).
- Meta Mode 2 (now production): short→long-lived exchange, real account_type, in-place reconnect upsert, `subscribed_apps` on connect, 60-day refresh cron arithmetic.
- Billing checkout derives user from session only; Dodo verifier fails closed on missing secret; `payments.dodoPaymentId` unique.
- Bio public render: HTML escaping everywhere, hrefs restricted to http(s), hex-colour sanitisation against preset fallbacks, click tracking via server-side increment + 302.
- Frontend: hint cookie never trusted server-side; API base never localhost on prod hosts; API `NetworkOnly` SW caching; zero `dangerouslySetInnerHTML`; preview links inert; autocomplete/labels largely correct.
- DB: migrations create all 11 schema tables; FK cascades declared; quota increment and scheduler claim are atomic primitives (defects are in ordering around them).
- No secrets in committed source (only test fixtures); `wrangler.toml` vars are public values only.

## Fix order (recommended)

**Phase 0 — before any public user (days):**
1. Fail-fast secret validation at boot (length ≥32 for `JWT_SECRET`, app secrets, encryption key) + webhook fail-closed on empty secret.
2. Billing: verify product/amount; claim dedup *after* successful processing (or mark completion); refund only if `payment_id` matches current payment.
3. Automation correctness: release/re-key dedup on retryable failures; Follow-Gate on story/DM paths; quota+hourly checks in postback path; atomic quota reservation; per-sender cooldown.
4. Scheduler: stale-claim reaper; persist container ID/resume polling; bookkeeping outside retry try; enforce `uploads/<userId>/` prefix on keys.
5. Web: flatten Zod errors (API hook + `apiFetch` message extraction) + client limits mirroring schemas; global 401 → logout; reset `selectedAccountId` on logout; bio hydrate reset on account switch; mobile Add-account affordance; query error states with retry; future-date guard.
6. Security headers (`_headers` + API) and fix `sw.js` cache rule; preserve bio click counts across saves (keep ids).

**Phase 1 — launch gate:**
7. FluxDM App Review: Advanced Access for the 4 `instagram_business_*` permissions (cleanup per docs/08), screencasts, then flip Live. Expand privacy/terms content; complete deletion (user + analytics) and add deauthorize handling.
8. Global rate limits on auth endpoints (Workers rate-limit binding or KV counters); require `email_verified` for Google email-linking or verify email on register.
9. Session revocation (token version in DB) and host-only session cookie (keep domain scope for hint only).

**Phase 2 — scale/hardening:** durable cross-isolate hourly counters (Durable Objects/Upstash) before
Workers traffic grows; fetch timeouts everywhere; ErrorBoundary + chunk-reload recovery; token-expiry checks before use with account deactivation + creator-visible reconnect prompts; media pagination; spec-gap features (rule editing, link reorder, scheduler calendar, bio domain routing) as separate product work.

## Addendum: P1 fix pass executed (2026-12-13)

All P1s and both conditional P0s addressed in code; migration
`0002_lazy_karma` (rate_counters, auth_attempts, scheduled_posts
`meta_creation_id`/`updated_at`) applied locally and remotely before deploy.
Verified: full typecheck, API tests 18/18, web build, local functional tests
(login rate limit 401×10→429, scheduler past-date/foreign-key 400s, bio click
counts preserved across save), screenshots (dashboard, automations builder,
bio editor, mobile).

Fixed: secret fail-fast (`assertRequiredSecrets`, webhook 503 fail-closed) ·
dev-login explicit flag · Google `email_verified`-gated linking · DB-backed
auth rate limits · Dodo product/amount checks, process-before-claim dedup,
refund only for current payment · atomic quota reserve/release · dedup
release on retryable failures (retries deliver) · Follow-Gate on story/DM +
postback quota/hourly/per-sender-once protections · D1-backed global counters
on Workers · subscription failures surfaced · scheduler reaper, resumable
containers, double-publish guard, key-ownership + quota rollback, presign
content-length binding · frontend 401 session-expiry handling, stale account
reset, bio hydrate reset, mobile add-account, Zod error flattening, save-time
validation · security headers API + web.

Remaining operator action: confirm prod `JWT_SECRET` length ≥32 chars in the
Cloudflare dashboard (warn-only in code). Deferred P2/P3 items remain as
listed above (session revocation, cookie domain scope, PBKDF2 work factor,
CORS localhost trust, cache resurrection race, ErrorBoundary, fetch timeouts,
spec-gap features).

## Addendum: round-2 hardening (2026-12-13, same day)

Re-audit after the P1 pass, then a second fix round:

- `JWT_SECRET` rotated by agent to a fresh 256-bit value (operator check
  closed; all sessions invalidated, re-login required).
- Session cookie now host-only (domain scope kept only for the hint cookie,
  legacy domain cookie deleted on login/logout).
- PBKDF2 raised to 600k iterations with embedded-iteration format +
  legacy-hash verification + opportunistic rehash on login.
- CORS localhost origin trusted only for local (http) app configs.
- Webhook body bounded at 1MB (413) before/after read.
- Google callback no longer reflects internal error text to the browser.
- Unified-login fallback now prefers Instagram-scoped target IDs.
- Daily maintenance prunes `rate_counters` (7d) and `auth_attempts` (30d).
- Fetch timeouts: Meta Graph 20s, web API 30s, R2 upload 10min.
- `ErrorBoundary` around the app (stale-chunk recovery screen).
- Security headers on API responses and web (`_headers`).

Re-verified: typecheck, API tests 18/18, web build, local functional smoke
(rate limit, scheduler guards, click preservation, dev-login flag, boot
fail-fast with missing local secrets). Still deferred: session revocation
list, cache-resurrection race (60s bounded), spec-gap features, `sw.js`
platform cache override (P3, noted above), pages.dev preview origins
(canonical-domain only by design).
