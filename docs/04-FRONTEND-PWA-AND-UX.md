# 04 — Frontend PWA, API Contract & UX Specification

> **Design Goal:** Zero tech friction. A non-technical creator opening `app.sprintdm.site` on mobile Safari, Android Chrome, or desktop Chrome should connect Instagram and launch their first Comment-to-DM automation in **under 60 seconds**.

---

## 1. Backend REST API Endpoints (`apps/api`)

All `/api/*` endpoints (except `/api/auth/*`, `/api/bio/public/*`, `/health`, and `/webhooks/*`) require a valid `sprintdm_session` HttpOnly JWT cookie.

### Auth & Session
- `POST /api/auth/register` / `POST /api/auth/login` — Email/password registration and login (`sprintdm_session` HttpOnly JWT cookie with server-side `token_version` revocation).
- `GET /api/auth/google` & `GET /api/auth/google/callback` — Google OAuth Sign-In (`email_verified`-gated account linking).
- `GET /api/auth/me` — Returns current `user`, `limits`, `monthlyUsage`, and connected `igAccounts`.
- `POST /api/auth/logout` — Increments `token_version` to revoke active JWTs and clears session cookies.

### Instagram Accounts
- `GET /api/ig/connect` — Redirects to Instagram Login OAuth (`https://www.instagram.com/oauth/authorize`, or Unified Login when `META_LOGIN_CONFIG_ID` is set).
- `GET /api/ig/callback` — Exchanges OAuth code, encrypts token, stores `ig_accounts` row (with `token_mode`), redirects to `APP_URL/dashboard?connected=...`.
- `GET /api/ig/accounts/:id/media` — Fetches creator's latest 25 Reels/Posts for visual post-picking.
- `DELETE /api/ig/accounts/:id` — Unsubscribes Meta webhooks (best-effort), deletes R2 media, child records, and encrypted token.

### Automation Rules
- `GET /api/rules?igAccountId=...` — Lists rules for the selected account.
- `POST /api/rules` — Creates rule (enforces `mediaId !== null` and `requireFollowGate === false` and max 2 `publicReplies` on `free` plan).
- `PATCH /api/rules/:id` — Updates rule or toggles `isEnabled`. Invalidates rule cache immediately.
- `DELETE /api/rules/:id` — Deletes rule.

### Content Scheduler
- `GET /api/scheduler?igAccountId=...` — Lists scheduled/published/failed posts.
- `POST /api/scheduler/upload-url` — Returns a 5-minute R2 presigned `PUT` URL (`max 100 MB` video / `8 MB` image) + `r2Key`.
- `DELETE /api/scheduler/uploads` — Deletes an unattached `uploads/<userId>/...` R2 object if post creation fails.
- `POST /api/scheduler` — Creates `scheduled_posts` record (enforces `15 posts/month` limit on `free` plan) after client finishes uploading to R2.
- `DELETE /api/scheduler/:id` — Atomically cancels non-publishing post and deletes its R2 object.

### Link-in-Bio (`API_URL/u/:slug`)
- `GET /api/bio?igAccountId=...` — Gets editor settings & links.
- `PUT /api/bio` — Updates slug (409 on conflict), bio text, preset/custom theme, and ordered links (preserving link click counts by ID).
- `GET /u/:slug` *(Public Edge Route)* — Renders server-rendered HTML page for `:slug` (with `@` prefix tolerated, preset themes, `"Powered by SprintDM"` badge on `free`, bot-filtered/deduped view count).
- `GET /u/:slug/click/:linkId` *(Public)* — Increments `link_in_bio_links.clicks` + `daily_analytics.linkClicks` and `302` redirects to target URL.

### Analytics & Billing
- `GET /api/analytics?igAccountId=...&days=7|30|90` — Returns time-series `daily_analytics` (Free capped to last 7 days; Lifetime unlimited) + latest 50 `recent_activity_logs`.
- `POST /api/billing/checkout` — Returns Dodo Payments checkout URL prefilled with `metadata[user_id]` & `email`.

---

## 2. PWA Configuration (`apps/web`)

Configure `vite-plugin-pwa`:
- `registerType: 'autoUpdate'`
- **Manifest (`manifest.webmanifest`):**
  - `name`: `"SprintDM — Instagram Creator Automation"`
  - `short_name`: `"SprintDM"`
  - `display`: `"standalone"`
  - `theme_color`: `"#6D28D9"` (or brand accent)
  - `background_color`: `"#09090B"`
  - Icons: `192x192`, `512x512`, `maskable` SVG/PNG.
- **Install Banner UX:** Show a non-intrusive *"Install SprintDM App (No App Store Needed)"* prompt inside Settings & Dashboard (handles Chrome `beforeinstallprompt` on Android/Desktop and shows a 2-step *"Tap Share → Add to Home Screen"* card on iOS Safari).

---

## 3. Core Frontend Routes (Shipped vs Planned Backlog)

Desktop uses a collapsible **Left Sidebar + Top Account Switcher**, collapsing cleanly on mobile viewports.

### Shipped Routes
1. **`/login`:**
   - Primary CTA: **"Continue with Instagram"**, plus **"Continue with Google"** and Email/Password sign-in & sign-up.
   - Non-tech Helper Accordion: *"Switching from a Personal Instagram account"* instructions.
2. **`/dashboard`:**
   - Top quota bar for Free users (`dmsSent / 2,500 DMs` + `postsScheduled / 15` + Creator Unlimited link).
   - 7-day KPI cards: DMs sent, Follow-Gate passes, Link-in-Bio clicks.
   - Recent activity table (`recent_activity_logs`).
3. **`/automations`:**
   - Inline visual rule builder (`?new=1` opens builder) with Trigger (`Comment on Post or Reel`, `Story reaction or reply`, `DM keyword reply`), recent media thumbnail picker, match mode + keywords, public replies, DM + button + Follow-Gate, and Live Instagram DM preview.
   - Rule cards with live enable/pause toggle and delete confirmation.
4. **`/scheduler`:**
   - Publishing queue list (with status polling while posts are scheduled/publishing) and upload dropzone directly to R2 presigned URL (`IMAGE` / `REELS`), with automatic R2 cleanup on create failure or cancel.
5. **`/bio`:**
   - Live Link-in-Bio editor with 6 preset themes (+ custom accent on Unlimited), ordered links, WYSIWYG preview, and copy-link button (`API_URL/u/:slug`).
6. **`/analytics`:**
   - 7/30/90-day metrics, daily DM bar chart, and daily breakdown table.
7. **`/billing`:**
   - Comparison card (`Free Starter $0` vs `Creator Unlimited $29`) + Dodo Payments checkout + `?success=1` return handling.

### Planned Product Backlog (Not Yet Shipped)
- `sprintdm.site/@username` apex domain routing (currently served on `API_URL/u/:slug`).
- Scheduler month/week calendar view and auto-attach rule picker UI (API supports `autoAttachRuleId`).
- Automation rule editing UI (API supports `PATCH /api/rules/:id`; UI currently supports create/toggle/delete).
- Link-in-Bio drag-and-drop link reordering and mobile bottom navigation bar.
