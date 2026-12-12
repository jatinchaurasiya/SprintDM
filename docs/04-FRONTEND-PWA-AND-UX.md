# 04 — Frontend PWA, API Contract & UX Specification

> **Design Goal:** Zero tech friction. A non-technical creator opening `app.sprintdm.site` on mobile Safari, Android Chrome, or desktop Chrome should connect Instagram and launch their first Comment-to-DM automation in **under 60 seconds**.

---

## 1. Backend REST API Endpoints (`apps/api`)

All `/api/*` endpoints (except `/api/auth/*`, `/api/bio/public/*`, `/health`, and `/webhooks/*`) require a valid `sprintdm_session` HttpOnly JWT cookie.

### Auth & Session
- `POST /api/auth/magic-link` — Send email sign-in link (or OTP code via Resend/SMTP; also allow 1-click **"Continue with Instagram"** to create/login a user directly without friction!).
- `GET /api/auth/me` — Returns current `user`, `plan` (`free` | `lifetime`), `monthlyUsage`, and connected `igAccounts`.
- `POST /api/auth/logout` — Clears session cookie.

### Instagram Accounts
- `GET /api/ig/connect` — Redirects to Instagram Login OAuth (`https://api.instagram.com/oauth/authorize`).
- `GET /api/ig/callback` — Exchanges OAuth code, encrypts token, stores `ig_accounts` row, redirects to `APP_URL/onboarding?connected=1`.
- `GET /api/ig/accounts/:id/media` — Fetches creator's latest 25 Reels/Posts from `graph.instagram.com/v21.0/me/media` for the visual post-picker.
- `DELETE /api/ig/accounts/:id` — Disconnects account and deletes encrypted token.

### Automation Rules
- `GET /api/rules?igAccountId=...` — Lists rules with 30-day summary counts (`dmsSent`, `followGatePassed`).
- `POST /api/rules` — Creates rule (enforces `mediaId !== null` and `requireFollowGate === false` and max 2 `publicReplies` on `free` plan).
- `PATCH /api/rules/:id` — Updates rule or toggles `isEnabled`. Invalidates 60s rule cache immediately.
- `DELETE /api/rules/:id` — Deletes rule.

### Content Scheduler
- `GET /api/scheduler?igAccountId=...` — Lists scheduled/published/failed posts.
- `POST /api/scheduler/upload-url` — Returns a 5-minute R2 presigned `PUT` URL (`max 100 MB` video / `8 MB` image) + `r2Key`. Enforces `15 posts/month` limit on `free` plan.
- `POST /api/scheduler` — Creates `scheduled_posts` record after client finishes uploading to R2.
- `DELETE /api/scheduler/:id` — Cancels post and deletes its R2 object.

### Link-in-Bio (`sprintdm.site/@username`)
- `GET /api/bio?igAccountId=...` — Gets editor settings & links.
- `PUT /api/bio` — Updates bio text, theme, and ordered links.
- `GET /u/:slug` *(Public Edge Route)* — Renders fast server-rendered/cached HTML page for `@username` (supports instant `<meta>` tags, mobile-first buttons, `"Powered by SprintDM"` badge on `free`).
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

## 3. Core Frontend Routes & Mobile-First UX

Use **Mobile Bottom Navigation** (`Dashboard`, `Automations`, `Scheduler`, `Bio`, `Analytics`) on `<768px` screens and a clean **Left Sidebar + Top Account Switcher** on desktop.

1. **`/login` & `/onboarding` (60-Second Setup):**
   - Primary CTA: **"Continue with Instagram"** (no messy email-password form required first).
   - Non-tech Helper Accordion: *"Need a Creator Account? Takes 10 seconds in Instagram → Settings → Account type → Switch to Professional."*
2. **`/dashboard`:**
   - Top quota bar for Free users (`1,240 / 2,500 DMs used this month` + `Upgrade to Unlimited for $29` CTA).
   - KPI cards: DMs Sent (7d), Follow-Gate Conversions, Link-in-Bio Clicks, Scheduled Posts Pending.
   - Live Activity Feed (`recent_activity_logs`).
3. **`/automations` & `/automations/new` (Visual Rule Builder):**
   - **Step 1 — Pick Trigger:** `Comment on Post/Reel` | `Story Reply / Reaction` | `DM Keyword`.
   - **Step 2 — Pick Post/Reel:** Visual grid of creator's real Instagram thumbnails (plus *"Any Post or Reel"* toggle marked with Lifetime badge).
   - **Step 3 — Keywords & Public Replies:** Tag-style keyword input (`GUIDE`, `LINK`, `PRICE`), plus randomized public reply templates.
   - **Step 4 — DM + Optional Follow-Gate:** Message editor + Link Button builder + Toggle for **Follow-Gate**.
   - **Right Panel (Live Instagram Preview):** Real-time phone mockup showing how the public comment reply and DM card look before clicking **Go Live**.
4. **`/scheduler`:**
   - Month/Week calendar + list view on mobile.
   - Drag-and-drop photo/Reel upload directly to R2 presigned URL with progress bar.
   - Checkbox: *"Auto-attach a Comment-to-DM rule as soon as this Reel goes live"* (huge creator workflow time-saver!).
5. **`/bio`:**
   - Live Link-in-Bio editor with drag-reorder links, theme picker, and copy-link button (`https://sprintdm.site/@username`).
6. **`/billing`:**
   - Clean comparison card (`Free $0` vs `Creator Unlimited $29`) + 1-click Dodo Payments checkout button.
