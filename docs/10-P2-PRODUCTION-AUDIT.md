# 10 — P2 Production Audit (re-audit at HEAD `1ecae70`)

Date: 2026-12-13. Scope: every P2 from `docs/09`, re-verified against current
code, plus a fresh hunt in the same areas. Report only — no code changed.
Severity key: **P2** moderate (degrades reliability/security/compliance, not
immediately exploitable or data-losing), effort S/M/L.

## Summary

38 distinct P2 items tracked from docs/09: **17 fixed** in the P1 rounds,
**21 open**. No previously-fixed P2 regressed. Two new P2-class findings from
this pass (N1, N2). Nothing below is currently exploitable end-to-end (the
P0/P1 layers hold); these are reliability, abuse-resistance, correctness and
compliance gaps that matter at public scale.

## Fixed in P1 rounds (verified closed)

| # | Item | Fix evidence |
|---|---|---|
| 1 | Session cookie domain-wide | Host-only session cookie; domain variant deleted on login/logout (`lib/session.ts`) |
| 2 | CORS trusts localhost in prod | Trusted only when `appUrl` is `http://` (`app.ts`) |
| 3 | PBKDF2 100k | 600k iterations, embedded in hash, legacy verify + login rehash (`lib/crypto.ts`, `routes/auth.ts`) |
| 4 | Monthly quota TOCTOU | Atomic reserve/release (`automation.ts reserveMonthlyDmQuota`) |
| 5 | Messaging paths skip hourly cap | `dm_hr` enforced in `processMessagingTextEvent` with retry |
| 6 | Carousel children not polled | Per-child readiness polling before parent (`services/scheduler.ts`) |
| 7 | Presigned upload size unbounded | `ContentLength` bound into presigned PUT (`lib/r2.ts`) |
| 8 | Cross-tenant R2 keys | `uploads/<userId>/` prefix enforced on create (`routes/scheduler.ts`) — was P1 |
| 9 | `autoAttachRuleId` unvalidated | Exists + owner + account + `comment` trigger verified at create |
| 10 | `[object Object]` validation errors | Zod issues flattened in `apiFetch` + `ApiError` |
| 11 | Login form had no client guards | Name required, password ≥8 checked client-side; server messages now readable |
| 12 | Automations saved dead rules | `canSave` requires keywords (non-`any`) and complete button pair; preview matches payload |
| 13 | Past-date scheduling publishes instantly | Server 400 + client `min` + submit guard |
| 14 | No fetch timeouts | Meta Graph 20s, web API 30s, R2 PUT 10min |
| 15 | Stale-chunk blank screen | `ErrorBoundary` recovery screen (`main.tsx`) |
| 16 | Bio save zeroes click counts | IDs preserved client-side; server restores clicks by ID (`routes/bio.ts`) |
| 17 | No security headers | API: nosniff/referrer/no-store on all responses; web `_headers`: DENY frame, nosniff, referrer, permissions |

## Open P2s (still to fix)

### Auth & sessions

| # | Item | Evidence (current) | Fix direction | Effort |
|---|---|---|---|---|
| P2-01 | Sessions irrevocable for 30 days; logout only clears cookie | No `tokenVersion`/revocation anywhere (`lib/jwt.ts`, `lib/session.ts`); stolen JWT survives logout | Add `users.token_version` (migration), embed `tv` claim, `requireAuth` compares, logout increments | M |
| P2-02 | Register/Google check-then-insert races → generic 500 (Google error reflection fixed) | `routes/auth.ts` register + callback lookups; unique violations bubble to `app.onError` | Catch unique-violation → 409 / clean redirect; upsert-style Google link | S |
| P2-03 | Webhook ingress: unbounded body read before verify (1MB bound added round-2 for declared length — chunked bodies still read fully first), replay flood reaches queue before dedup, synthetic postback `mid` defeats dedup | `routes/webhooks.ts:51,115` (`${senderIgsid}:${Date.now()}`) | Stream-limit body; dedup at ingress for comment/postback keys; synthesize mid from payload hash (sender+payload+minute bucket) instead of `Date.now()` | S |

### Automation & Meta services

| # | Item | Evidence | Fix direction | Effort |
|---|---|---|---|---|
| P2-04 | Invalid-token errors never deactivate accounts in automation path (scheduler now fails fast + keeps media) | `isTokenInvalid` used only in `services/scheduler.ts:308`; zero hits in `automation.ts` | On token-invalid: set `igAccounts.isActive=0`, invalidate cache, log `error` with reconnect hint | S |
| P2-05 | Token refresh/exchange raw fetches have no timeout; per-account failures swallowed silently; one hang blocks cleanup for all accounts | `meta-oauth.ts` refresh loop raw `fetch`, empty catch, cleanup after loop | `AbortSignal.timeout(20s)` per fetch, per-account try/catch with `console.warn`, cleanup in `finally`/per-account | S |
| P2-06 | Corrupt rule JSON / decrypt failures can still poison jobs (ctx build parses JSON unguarded) | `automation.ts:113-116` `JSON.parse` in `getAccountContext` map | Safe-parse with fallbacks per rule (skip corrupt rule, log) | S |
| P2-07 | Account-context cache resurrection ≤60s (stale plan/rules/token after update/invalidation race) | `automation.ts:100-128` cacheSet after DB read, no version | Include a DB `updated_at` max in cache key, or drop TTL to 10s; simplest: re-check `isActive` on hit | S |
| P2-08 | Account transfer on reconnect overwrites owner, bypasses recipient plan limit; old owner's rules/posts/bio keep stale `userId` | `meta-oauth.ts:299-315` update sets `userId` unconditionally | On transfer: enforce recipient limit first; cascade `userId` update to rules/posts/bio or delete/reassign atomically | M |
| P2-09 | New-account limit check is racy and counts inactive rows | `meta-oauth.ts:322-345` read-then-insert, no `isActive` filter | Atomic conditional insert (like quota reserve); count only `isActive=1` | S |
| P2-10 | Graph host chosen by current global config, not per-account token origin (mode-switch window breaks un-reconnected accounts; scheduler can burn retries) | `meta-graph.ts:5-9`; accounts store no token-mode field | Store `tokenMode` on `ig_accounts` at connect; resolve host per account; scheduler: token-invalid already preserves media | M |
| P2-11 | Unified-mode token expiry assumed 10y; dormant while legacy is active — becomes live risk only on rollback to Mode 1 | `meta-oauth.ts:160-170,394-395` | If Mode 1 ever re-enabled: record real `expires_in`, refresh SUAT path, expiry checks before use | M (defer) |
| P2-12 | Disconnect leaves R2 objects and Meta `subscribed_apps` behind | `routes/ig-accounts.ts` delete: DB row + cache only | On disconnect: delete R2 keys of its scheduled posts; POST unsubscribe | S |

### Scheduler & media

| # | Item | Evidence | Fix direction | Effort |
|---|---|---|---|---|
| P2-13 | Failed upload flow orphans R2 objects (PUT succeeds, create fails; no cleanup endpoint for bare keys) | `SchedulerPage.tsx` 3-step flow; no DELETE upload route | Add `DELETE /api/scheduler/uploads/:key` (own-prefix check) + client cleanup on create failure | S |
| P2-14 | DELETE post races publishing claim (409 guard added for `publishing`, but claim between check and delete still possible) | `routes/scheduler.ts` delete path | Conditional delete `WHERE status != 'publishing'` with row-count check → 409 | S |

### Frontend reliability & a11y

| # | Item | Evidence | Fix direction | Effort |
|---|---|---|---|---|
| P2-15 | Session expiry mid-session renders fake empty states on Automations/Scheduler/Bio (queries ignore `isError`); Dashboard/Analytics main queries already handle | `isError` count = 0 in Automations/Bio/Scheduler/Billing pages | Shared `QueryError` banner + retry per page (pattern exists in Dashboard) | S |
| P2-16 | Logout hangs silently on network failure (no try/catch; void rejection) | `Layout.tsx:87-91,138` | try/catch → always clear local state + navigate; show toast on failure | S |
| P2-17 | Scheduler cancel DELETE has no error feedback (dialog just sits) | `SchedulerPage.tsx:154` deleteMutation has no `onError` | onError → notice banner in dialog | S |
| P2-18 | Cold-start `/me` transient failure → login screen, deep link lost, no recovery | `App.tsx:83` `retry:false`, no focus refetch | Retry once on network error (not 401); preserve intended route through login redirect | S |
| P2-19 | Billing return (`?success=1`) unread; stale `me` (60s) shows Upgrade after paying | `BillingPage.tsx` never reads param | On mount: if `success=1`, invalidate `auth-me` + show confirmation banner, strip param | S |
| P2-20 | Client length limits only partially mirrored (name/DM sliced; keywords, replies, bio fields rely on server 400s — now readable, but still round-trip failures) | `AutomationsPage`, `BioPage` handlers | Slice/validate all fields per `packages/shared` schemas at input | S |
| P2-21 | A11y: banners have no live region; identical accessible names on repeated link rows/cancel buttons; dialog doesn't identify the post | `role=alert` count = 0 in pages; `BioPage`/`SchedulerPage` labels | `role="alert"` on error banners (Astryx prop pass-through check), per-item labels ("Remove <title>"), post caption in dialog text | S |

### Infra, legal, docs

| # | Item | Evidence | Fix direction | Effort |
|---|---|---|---|---|
| P2-22 | Data deletion incomplete: endpoint deletes only `igAccounts` rows; `users` row, daily analytics and monthly usage remain; cascade relies on unverified D1 FK enforcement; no dedicated deauthorize handler (deletion endpoint reused) | `routes/health.ts:53-77`; `dailyAnalytics.userId` has no FK | Delete user-owned rows explicitly (analytics, usage, logs) by `userId`+igUserId; test on local D1 that cascades fire; add deauthorize route delegating to same deletion | M |
| P2-23 | `sw.js` served `max-age=14400` despite `_headers` `max-age=0` (platform override suspected) | Live curl vs `public/_headers` | Investigate Pages rule precedence (try `/sw.js` variants, check dist output); worst case accept + document: SW `autoUpdate` still checks hourly via browser update checks | S |
| P2-24 | Bio view counter increments on every GET (bots inflate stats) | Public GET in `routes/bio.ts` unconditional increment | Light bot filter (UA check) or dedupe by signed cookie/IP-day — accept if stats are directional only | S |
| P2-25 | Privacy/terms are single-paragraph stubs — thin for App Review scrutiny | `routes/health.ts:29-51` | Expand: data collected, Meta permissions, retention, deletion, contact, sub-processors (Cloudflare/Dodo) | S (copy) |
| P2-26 | Docs drift: `docs/04` promises `sprintdm.site/@username`, scheduler calendar, auto-attach UI, rule editing, link drag-reorder — none built; `PUBLIC_BIO_BASE_URL` config unused (bio URLs built from `API_URL`) | docs/04 vs routes; grep `publicBioBaseUrl` (tests only) | Either build (product backlog) or correct docs to shipped behavior; wire or remove the dead config | S |

## New findings this pass

| # | Sev | Finding | Evidence |
|---|---|---|---|
| N1 | P2 | **Bio slug race → 500**: PUT looks up page by `igAccountId`, then inserts/updates slug with no conflict pre-check; two users claiming the same slug (or double-submit) hit the unique constraint as a generic 500 | `routes/bio.ts` PUT insert/update; `linkInBioPages.slug` unique in schema |
| N2 | P3 | Scheduler GET spreads the raw row (`r2KeysJson`, `metaCreationId`) to the client — own data only, but leaks internals | `routes/scheduler.ts` GET mapping |

## Suggested P2 fix order

1. **Quick reliability trio (S each):** P2-15 error states, P2-16 logout, P2-17 delete feedback — users currently can't tell failure from empty.
2. **Automation hardening (S):** P2-04 token-invalid deactivation, P2-05 refresh timeouts/logging, P2-06 safe JSON parse, P2-07 cache TTL/check.
3. **Correctness (S–M):** P2-08/09 account transfer + atomic limits, P2-13 upload cleanup, P2-14 conditional delete, P2-19 billing return, P2-02 race→409, N1 slug conflict → 409.
4. **Compliance (M):** P2-22 deletion completeness + deauthorize, P2-25 legal copy expansion (also App Review prerequisites).
5. **Bigger (M, schedule deliberately):** P2-01 session revocation, P2-10 per-account token mode, P2-03 ingress dedup hardening, P2-18 cold-start recovery, P2-21 a11y pass, P2-23 sw.js investigation, P2-26 docs/spec reconciliation.
