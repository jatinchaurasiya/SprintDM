# 02 — Database Schema & Data Retention Specification

> **Design Rule for High Scale:** Never insert a permanent database row for every incoming Instagram comment or DM. On Stage 1 (Cloudflare D1), row writes cost money/quota. Store **aggregated hourly/daily analytics rollups** in `daily_analytics` and keep raw activity logs capped to a **30-day rolling window**.

All schemas below target **Drizzle ORM (`drizzle-orm/sqlite-core`)**, running natively on **Cloudflare D1** (Stage 1) and **SQLite WAL mode** on Hostinger VPS (Stage 2).

---

## 1. Tables & Drizzle Schema Specification (`apps/api/src/db/schema.ts`)

### `users`
Stores creator accounts, plan tier, and billing metadata.
- `id`: `TEXT PRIMARY KEY` (UUID v4)
- `email`: `TEXT UNIQUE` (nullable if logged in strictly via IG initially; prompted in onboarding)
- `name`: `TEXT`
- `plan`: `TEXT NOT NULL DEFAULT 'free'` (`'free' | 'lifetime'`)
- `dodoCustomerId`: `TEXT`
- `dodoPaymentId`: `TEXT`
- `upgradedAt`: `INTEGER` (Unix epoch ms)
- `createdAt`: `INTEGER NOT NULL`
- `updatedAt`: `INTEGER NOT NULL`

### `ig_accounts`
Connected Instagram Creator/Business accounts (1 on Free, up to 3 on Lifetime).
- `id`: `TEXT PRIMARY KEY` (UUID)
- `userId`: `TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE`
- `igUserId`: `TEXT NOT NULL UNIQUE` (Instagram-scoped user ID from OAuth)
- `username`: `TEXT NOT NULL`
- `profilePicUrl`: `TEXT`
- `accountType`: `TEXT NOT NULL` (`'CREATOR' | 'BUSINESS'`)
- `accessTokenEncrypted`: `TEXT NOT NULL` (AES-256-GCM `iv:cipher:tag`)
- `tokenExpiresAt`: `INTEGER NOT NULL` (Unix epoch ms, 60 days from issue)
- `lastRefreshedAt`: `INTEGER NOT NULL`
- `isActive`: `INTEGER NOT NULL DEFAULT 1` (`0 | 1`, boolean)
- `createdAt`: `INTEGER NOT NULL`
- **Index:** `idx_ig_accounts_user_id` on `(userId)`

### `automation_rules`
Comment-to-DM, Story Reaction/Reply-to-DM, and DM-Keyword rules.
- `id`: `TEXT PRIMARY KEY` (UUID)
- `userId`: `TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE`
- `igAccountId`: `TEXT NOT NULL REFERENCES ig_accounts(id) ON DELETE CASCADE`
- `name`: `TEXT NOT NULL`
- `triggerType`: `TEXT NOT NULL` (`'comment' | 'story_reply' | 'dm_keyword'`)
- `mediaId`: `TEXT` (IG Media ID; `NULL` = **Any Post/Reel** global trigger — Lifetime only)
- `mediaThumbnailUrl`: `TEXT`
- `mediaCaptionPreview`: `TEXT`
- `matchType`: `TEXT NOT NULL DEFAULT 'contains'` (`'exact' | 'contains' | 'any'`)
- `keywordsJson`: `TEXT NOT NULL DEFAULT '[]'` (JSON string array, lowercase trimmed, e.g. `["guide","link","price"]`)
- `publicRepliesJson`: `TEXT NOT NULL DEFAULT '[]'` (JSON string array for randomized public comment replies, e.g. `["Sent! Check your DM 👇","Just messaged you!"]`; Free capped at 2 variations)
- `dmText`: `TEXT NOT NULL`
- `dmButtonsJson`: `TEXT NOT NULL DEFAULT '[]'` (JSON array of `{ title: string, url: string }`, max 3 buttons per Meta spec)
- `requireFollowGate`: `INTEGER NOT NULL DEFAULT 0` (`0 | 1` — Lifetime only)
- `followGatePrompt`: `TEXT` (Message sent in Step 1 with `"Tap to Unlock"` button)
- `notFollowingMessage`: `TEXT` (Message sent if `is_user_follow_business === false`)
- `isEnabled`: `INTEGER NOT NULL DEFAULT 1` (`0 | 1`)
- `createdAt`: `INTEGER NOT NULL`
- `updatedAt`: `INTEGER NOT NULL`
- **Index:** `idx_rules_account_enabled` on `(igAccountId, triggerType, isEnabled)`

### `scheduled_posts`
Calendar posts & Reels staged temporarily in R2.
- `id`: `TEXT PRIMARY KEY` (UUID)
- `userId`: `TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE`
- `igAccountId`: `TEXT NOT NULL REFERENCES ig_accounts(id) ON DELETE CASCADE`
- `mediaType`: `TEXT NOT NULL` (`'IMAGE' | 'REELS' | 'CAROUSEL'`)
- `r2KeysJson`: `TEXT NOT NULL` (JSON array of R2 object keys, deleted immediately after publish)
- `caption`: `TEXT NOT NULL DEFAULT ''`
- `scheduledAt`: `INTEGER NOT NULL` (Unix epoch ms UTC)
- `status`: `TEXT NOT NULL DEFAULT 'scheduled'` (`'draft' | 'scheduled' | 'publishing' | 'published' | 'failed'`)
- `igMediaId`: `TEXT` (Set after publish, can auto-attach a Comment-to-DM rule!)
- `autoAttachRuleId`: `TEXT` (Optional rule ID to bind once `igMediaId` is created)
- `errorMessage`: `TEXT`
- `retryCount`: `INTEGER NOT NULL DEFAULT 0`
- `createdAt`: `INTEGER NOT NULL`
- **Index:** `idx_sched_due` on `(status, scheduledAt)`

### `link_in_bio_pages` & `link_in_bio_links`
Hosted at `https://sprintdm.site/@{slug}` (or `app.sprintdm.site/u/{slug}`).
- **`link_in_bio_pages`**:
  - `id`: `TEXT PRIMARY KEY`
  - `userId`: `TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE`
  - `igAccountId`: `TEXT NOT NULL UNIQUE REFERENCES ig_accounts(id) ON DELETE CASCADE`
  - `slug`: `TEXT NOT NULL UNIQUE` (lowercase alphanumeric + `_` `.`, synced from IG username)
  - `displayName`: `TEXT NOT NULL`
  - `bioText`: `TEXT NOT NULL DEFAULT ''`
  - `avatarUrl`: `TEXT`
  - `themeJson`: `TEXT NOT NULL DEFAULT '{}'` (colors, button style; Lifetime unlocks custom themes)
  - `totalViews`: `INTEGER NOT NULL DEFAULT 0`
  - `updatedAt`: `INTEGER NOT NULL`
- **`link_in_bio_links`**:
  - `id`: `TEXT PRIMARY KEY`
  - `pageId`: `TEXT NOT NULL REFERENCES link_in_bio_pages(id) ON DELETE CASCADE`
  - `title`: `TEXT NOT NULL`
  - `url`: `TEXT NOT NULL`
  - `sortOrder`: `INTEGER NOT NULL DEFAULT 0`
  - `clicks`: `INTEGER NOT NULL DEFAULT 0`
  - `isActive`: `INTEGER NOT NULL DEFAULT 1`

### `monthly_usage`
Enforces Free Tier limits (`2,500 DMs/mo`, `15 scheduled posts/mo`) atomically without scanning logs.
- `userId`: `TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE`
- `monthKey`: `TEXT NOT NULL` (e.g. `'2026-12'`)
- `dmsSent`: `INTEGER NOT NULL DEFAULT 0`
- `postsScheduled`: `INTEGER NOT NULL DEFAULT 0`
- **Primary Key:** `(userId, monthKey)`

### `daily_analytics`
Permanent, ultra-compact daily rollup table (1 row per rule per day).
- `date`: `TEXT NOT NULL` (`'YYYY-MM-DD'` UTC)
- `userId`: `TEXT NOT NULL`
- `igAccountId`: `TEXT NOT NULL`
- `ruleId`: `TEXT NOT NULL` (or `'__bio__'` for bio clicks)
- `commentsMatched`: `INTEGER NOT NULL DEFAULT 0`
- `dmsSent`: `INTEGER NOT NULL DEFAULT 0`
- `followGatePrompts`: `INTEGER NOT NULL DEFAULT 0`
- `followGatePassed`: `INTEGER NOT NULL DEFAULT 0`
- `linkClicks`: `INTEGER NOT NULL DEFAULT 0`
- **Primary Key:** `(date, igAccountId, ruleId)`
- **Index:** `idx_analytics_user_date` on `(userId, date)`

### `recent_activity_logs`
Shows the last 30 days of recent triggers in the dashboard UI (pruned nightly).
- `id`: `TEXT PRIMARY KEY`
- `userId`: `TEXT NOT NULL`
- `igAccountId`: `TEXT NOT NULL`
- `ruleId`: `TEXT`
- `eventType`: `TEXT NOT NULL` (`'comment_dm' | 'story_dm' | 'follow_gate_pass' | 'follow_gate_fail' | 'error'`)
- `commenterUsername`: `TEXT`
- `triggerText`: `TEXT` (Truncated to 140 chars)
- `status`: `TEXT NOT NULL` (`'sent' | 'waiting_follow' | 'skipped_quota' | 'failed'`)
- `errorDetail`: `TEXT`
- `createdAt`: `INTEGER NOT NULL`
- **Index:** `idx_logs_account_time` on `(igAccountId, createdAt DESC)`

### `processed_events`
Prevents duplicate DMs when Meta or Dodo retries a webhook.
- `eventKey`: `TEXT PRIMARY KEY` (e.g., `meta:comment:<comment_id>` or `dodo:<webhook-id>`)
- `createdAt`: `INTEGER NOT NULL`
- **Index:** `idx_processed_created` on `(createdAt)` (Cron deletes rows older than 7 days).

### `payments`
Audit trail for Dodo Payments checkouts and refunds.
- `id`: `TEXT PRIMARY KEY`
- `userId`: `TEXT NOT NULL REFERENCES users(id)`
- `dodoPaymentId`: `TEXT NOT NULL UNIQUE`
- `amountCents`: `INTEGER NOT NULL`
- `currency`: `TEXT NOT NULL`
- `status`: `TEXT NOT NULL` (`'succeeded' | 'refunded' | 'disputed'`)
- `createdAt`: `INTEGER NOT NULL`

---

## 2. Database Maintenance & Cron Policies
Run daily at `02:00 UTC`:
1. `DELETE FROM processed_events WHERE created_at < (now - 7 days)`
2. `DELETE FROM recent_activity_logs WHERE created_at < (now - 30 days)`
3. Never delete `daily_analytics`—this powers permanent historical analytics charts using only ~30 rows/month per active rule.
