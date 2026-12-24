# 12 — Production Status, Root Fixes & Meta App Review Readiness

Date: 2026-12-20. Companion to `docs/05`, `docs/08`, `docs/09`, `docs/10`, and `docs/11`.

---

## 1. Current Live State (Verified 2026-12-20)

| Surface / Flow | Status | Evidence |
|---|---|---|
| API Worker (`sprintdm-api`) | Live (`70bcda96-a728-4524-a5e3-9ba9af61c9da`) | `https://api.sprintdm.site/health` → `200`, all 4 test files (`33/33`) and `pnpm typecheck` passing |
| Web PWA (`sprintdm-web`) | Live (`https://app.sprintdm.site`) | Deployed (`94203710.sprintdm-web.pages.dev`), HTTP `200` |
| Database (`sprintdm-db`, D1) | Migrated (`0007_sloppy_texas_twister`) | Applied locally and remotely (`webhook_events` + `ig_accounts.ig_app_scoped_id`) |
| Meta App Mode | **Live** (`862588729467085` / IG App `1590964776109557`) | Business Verification (`1826892308028361`) verified; webhook `comments`/`messages`/`messaging_postbacks` subscribed |
| Comment-to-DM + Email Capture | **Working live** | `@jatinfx_fvg` commented `test` → public reply + email prompt (`waiting_email`) → replied `chaursiajatin7@gmail.com` → final DM delivered (`sent`), `daily_analytics` `comments_matched: 1, dms_sent: 2` |
| Content Scheduling (Reels & Images) | **Working live** | Reel `17973777945229658` published (`10:40Z`); test Image `18123429580802144` published in Live mode (`15:45Z`) |
| Compliance Endpoints | **Verified `200` live** | `/privacy`, `/terms`, `/deletion-status` all return `200` on `api.sprintdm.site` |

---

## 2. Root Issues Diagnosed & Fixed (2026-12-20)

1. **Meta App Mode blocking webhook delivery:**
   - Under **Instagram API with Instagram Login**, Meta explicitly requires `App Mode: Live` (`To receive webhooks, app mode should be set to "Live"`). While in `Development` mode, Meta dispatched zero webhook POSTs (`webhook_events` had 0 rows). Toggling to **Live** resolved live comment webhook delivery immediately.
2. **Dual-secret Meta webhook & deletion verification (`apps/api/src/routes/webhooks.ts`, `apps/api/src/routes/health.ts`):**
   - `POST /webhooks/meta` and `/webhooks/meta/data-deletion` + `/deauthorize` now verify `X-Hub-Signature-256` / `signed_request` against both `META_APP_SECRET` and `INSTAGRAM_APP_SECRET`.
3. **Instagram Login dual-ID matching (`ig_user_id` vs `ig_app_scoped_id`):**
   - Added `ig_accounts.ig_app_scoped_id` (populated from `/me?fields=id,user_id,username,...`, e.g., `17841479960902633` + `29405415785746287` for `@jatin_sxcks`) so webhook `entry.id` and deletion `user_id` match either identifier.
4. **Private Reply template fallback & deterministic rule matching (`apps/api/src/services/automation.ts`, `packages/shared/src/constants.ts`):**
   - `dispatchTrackedRuleDm` falls back to plain-text Private Reply with tracked `/r/:deliveryId` URLs if Meta rejects a `generic` template on `recipient.comment_id` with HTTP `400`; Follow-Gate Step 1 falls back from `button` template to `generic` template.
   - Rules sort deterministically (`specific_media` before `next_media`, newest `createdAt` first), and `matchesRuleText` ignores empty keywords.
5. **Webhook & DM diagnostics + missed-comment sync (`apps/api/src/routes/ig-accounts.ts`, `apps/api/src/services/meta-graph.ts`, `apps/web/src/pages/AutomationsPage.tsx`):**
   - Added `GET /api/ig/accounts/:id/diagnostics`, `POST /api/ig/accounts/:id/resubscribe`, `POST /api/ig/accounts/:id/sync-comments`, and `webhook_events` ingress logging (`invalid_signature`, `unknown_account`, `no_rule_match`, `enqueued`, `duplicate`).
   - Fixed `fetchMediaComments` (`IGComment` uses `id,text,timestamp,from{id,username}` without invalid top-level `username`, with fallback to `id,text,timestamp`).
6. **Meta Data Deletion URL & full account cleanup (`apps/api/src/routes/health.ts`, `apps/api/src/services/account-cleanup.ts`, `apps/api/src/services/dodo.ts`):**
   - Updated `POST /webhooks/meta/data-deletion` to return `${apiUrl}/deletion-status?code=...` (live `200`, fixing `404` on `sprintdm.site/deletion-status`).
   - Account cleanup now removes `email_capture_sessions`, `captured_leads`, `automation_deliveries`, and `webhook_events` and invalidates both ID caches.
7. **Runtime & editor polish (`apps/api/src/adapters/worker-adapters.ts`, `apps/api/src/entries/server.ts`, `apps/site/src/styles.css`):**
   - Logged unhandled `waitUntil` errors in `worker-adapters.ts`, scheduled `runDueAutomationReminders` in `server.ts`, and restored `--color-cta-primary-hover` in `apps/site/src/styles.css`.

---

## 3. Done vs. Waiting for Meta App Review

### Done
- [x] Business Verification (`1826892308028361`) verified
- [x] App Mode toggled to **Live**
- [x] Live comment-to-DM + public reply + email capture + final DM verified end-to-end (`@jatin_sxcks` ← `@jatinfx_fvg`)
- [x] Live **Content Scheduling** verified in Live mode (`IMAGE` post `18123429580802144` published at `2026-12-20T15:45:00Z`)
- [x] Live test calls made for all 4 `instagram_business_*` permissions

### Still Waiting / Remaining Before Public Commercial Launch
1. **Wait up to 24 hours for Meta's `API calls` counters to unlock `Request advanced access`:**
   - Currently `instagram_business_basic` (`Active (22)`) and `instagram_business_manage_messages` are in the App Review Request; waiting for `instagram_business_manage_comments` and `instagram_business_content_publish` to flip from `Ready to use (0)` → `Active (1+)` so **Request advanced access** can be clicked on both.
2. **Clean up App Review → Requests draft (before submitting):**
   - Submit **only** the 4 Instagram Login permissions:
     - `instagram_business_basic`
     - `instagram_business_manage_comments`
     - `instagram_business_manage_messages`
     - `instagram_business_content_publish`
   - Remove all legacy Facebook-Login / unused permissions (`instagram_basic`, `instagram_content_publish`, `instagram_manage_comments`, `instagram_manage_messages`, `pages_show_list`).
3. **Meta App Settings → Basic polish:**
   - Set **User data deletion** to **Data deletion callback URL** → `https://api.sprintdm.site/webhooks/meta/data-deletion` (verified `200`).
   - Confirm `api.sprintdm.site` and `app.sprintdm.site` are listed in **App domains** alongside `sprintdm.site` (if accepted).
4. **Record & upload 4 screencasts** (1 per `instagram_business_*` permission per `docs/05`) and submit Meta App Review.
5. **Post-App-Review commercial launch items:**
   - Bind the Cloudflare Worker routes from `apps/api/wrangler.toml` (`sprintdm.site/@*`, `sprintdm.site/u/*`, `sprintdm.site/deletion-status*`, `sprintdm.site/sitemap-creators.xml`) so `sprintdm.site/@username` Link-in-Bio URLs resolve publicly.
   - Verify live Dodo Payments `$29` checkout + webhook (`https://api.sprintdm.site/webhooks/dodo`), 24–48h R2 lifecycle rule on `sprintdm-media`, and uptime monitoring on `https://api.sprintdm.site/health`.
