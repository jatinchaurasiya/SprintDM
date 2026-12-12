# 03 — Meta Instagram API & Automation Engine Specification

> **API Product:** **Instagram API with Instagram Login** (*Business Login for Instagram*). Supports both **Creator** and **Business** accounts directly via Instagram credentials without requiring a linked Facebook Page. Personal accounts are not supported by Meta.

---

## 1. Required OAuth Scopes
Request these exact scopes during Instagram Login:
- `instagram_business_basic`
- `instagram_business_manage_comments`
- `instagram_business_manage_messages`
- `instagram_business_content_publish`

---

## 2. Instagram OAuth 2.0 Flow & Token Lifecycle

### Step 1: Authorize Redirect (`GET /api/ig/connect`)
1. Generate cryptographically random `nonce`, sign a stateless HS256 OAuth `state` JWT (with `userId` + `nonce`, 10-min TTL), and set an `HttpOnly` `sprintdm_oauth_nonce` CSRF cookie.
2. Redirect user to **Business Login for Instagram** (using **`INSTAGRAM_APP_ID`**, NOT the main Meta App ID):
   ```text
   https://www.instagram.com/oauth/authorize
     ?force_reauth=true
     &client_id={INSTAGRAM_APP_ID}
     &redirect_uri={META_OAUTH_REDIRECT_URI}
     &response_type=code
     &scope=instagram_business_basic,instagram_business_manage_comments,instagram_business_manage_messages,instagram_business_content_publish
     &state={signedState}
   ```

### Step 2: Callback & Token Exchange (`GET /api/ig/callback`)
1. Verify signed `state` JWT + double-submit `sprintdm_oauth_nonce` cookie. Strip any trailing `#_` from `code` (`code.replace(/#_$/, '')`).
2. Exchange `code` for a **1-hour short-lived token** (using **`INSTAGRAM_APP_ID`** & **`INSTAGRAM_APP_SECRET`**):
   - `POST https://api.instagram.com/oauth/access_token` (`application/x-www-form-urlencoded`):
     `client_id`, `client_secret`, `grant_type=authorization_code`, `redirect_uri`, `code`.
3. Immediately exchange short-lived token for a **60-day long-lived token** (using **`INSTAGRAM_APP_SECRET`**):
   - `GET https://graph.instagram.com/access_token?grant_type=ig_exchange_token&client_secret={INSTAGRAM_APP_SECRET}&access_token={SHORT_TOKEN}`
   - Response returns `{ access_token, token_type, expires_in: 5184000 }`.
4. Fetch profile info:
   - `GET https://graph.instagram.com/v21.0/me?fields=user_id,username,account_type,profile_picture_url&access_token={LONG_TOKEN}`
5. Enforce account limit (`1` for `free`, `3` for `lifetime`), encrypt `access_token` via AES-256-GCM, upsert `ig_accounts`, and auto-create a default `link_in_bio_pages` row if missing.
6. Subscribe the account to app webhooks (`POST https://graph.instagram.com/v21.0/{ig_user_id}/subscribed_apps?subscribed_fields=comments,messages`).

### Step 3: Silent Token Auto-Refresh (Daily Cron)
- Query `ig_accounts` where `isActive = 1` and `lastRefreshedAt < (now - 40 days)` (tokens must be >24h old and not yet expired).
- Call `GET https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token={CURRENT_TOKEN}`.
- Re-encrypt and update `accessTokenEncrypted`, `tokenExpiresAt`, `lastRefreshedAt`. If Meta returns an invalid/revoked token error (`190`), mark `isActive = 0` so the dashboard prompts the creator to reconnect.

---

## 3. Meta Webhook Endpoint (`GET` & `POST /webhooks/meta`)

### Verification Challenge (`GET /webhooks/meta`)
Check `hub.mode === 'subscribe'` and `hub.verify_token === META_WEBHOOK_VERIFY_TOKEN` -> return plain text `hub.challenge` with HTTP `200`. Else `403`.

### Event Ingestion (`POST /webhooks/meta`)
1. Read **raw body text** BEFORE parsing JSON.
2. Verify `X-Hub-Signature-256` (`sha256=<hex>`) using HMAC-SHA256 with `META_APP_SECRET` in constant time. Return `401` if invalid.
3. Return HTTP `200 OK` **immediately** (<200ms) while dispatching processing via `adapters.enqueue(...)` (`ctx.waitUntil` on Stage 1 Workers, BullMQ on Stage 2 VPS) so Meta never times out or disables the webhook.

---

## 4. Automation Engine Workflows

### A. Comment-to-DM & 2-Step Follow-Gate
When webhook receives `entry[].changes[]` where `field === 'comments'`:
1. **Extract:** `igUserId = entry.id`, `commentId = value.id`, `mediaId = value.media.id`, `commenterId = value.from.id`, `commenterUsername = value.from.username`, `text = value.text`.
2. **Safety Guards:**
   - **Ignore self:** If `commenterId === igUserId`, ignore (never reply to creator's own replies!).
   - **Idempotency:** Insert `meta:comment:${commentId}` into `processed_events`. If already exists, exit immediately.
3. **Rule Matching (Use 60s Cached Rules per `igUserId`):**
   - Find enabled `comment` rules for `igAccountId` where `(rule.mediaId === mediaId OR rule.mediaId === null)` — prefer specific `mediaId` rules over `ALL_POSTS` (`null`).
   - Match `text.toLowerCase()` against `keywordsJson` (`exact`: full match; `contains`: word/substring match; `any`: matches any non-empty comment).
   - If **no rule matches**, **STOP IMMEDIATELY** — write nothing to `daily_analytics` or `recent_activity_logs`!
4. **Quota Check (`free` Plan):**
   - Atomically check `monthly_usage.dmsSent`. If `user.plan === 'free'` and `dmsSent >= 2500`, log `skipped_quota` once and exit (notify creator in UI).
5. **Public Comment Reply (Viral-Safe):**
   - Pick a random string from `rule.publicRepliesJson`.
   - **Rate-Limit Guard:** Check `adapters.incrementCounter("puc:" + igUserId, 3600)`. If `<= 150` in the current hour, `POST https://graph.instagram.com/v21.0/{commentId}/replies` with `{ message }`. If `> 150/hr`, **skip the public reply** to protect Meta's 200/hr BUC ceiling and preserve quota for Private DMs!
6. **Send Private DM (Standard vs. Follow-Gate):**
   - **Case 1 — `requireFollowGate === 0` (Standard Instant DM):**
     - Append `"\n\n⚡ Sent via SprintDM"` if `user.plan === 'free'`.
     - Send Private Reply via `POST https://graph.instagram.com/v21.0/{igUserId}/messages`:
       ```json
       {
         "recipient": { "comment_id": "<commentId>" },
         "message": {
           "attachment": {
             "type": "template",
             "payload": {
               "template_type": "generic",
               "elements": [{
                 "title": "<rule.dmText>",
                 "buttons": [
                   { "type": "web_url", "url": "<btn.url>", "title": "<btn.title>" }
                 ]
               }]
             }
           }
         }
       }
       ```
       *(If `dmButtonsJson` is empty, send simple `{ "recipient": { "comment_id": commentId }, "message": { "text": dmText } }`.)*
   - **Case 2 — `requireFollowGate === 1` (2-Step Follow-Gate):**
     - **Why 2 steps:** Meta returns `403` (`platform.instagram.230`) if you check `is_user_follow_business` before the user consents by initiating/tapping inside DMs.
     - **Step 1 (Send Prompt with Postback Button):**
       ```json
       {
         "recipient": { "comment_id": "<commentId>" },
         "message": {
           "attachment": {
             "type": "template",
             "payload": {
               "template_type": "button",
               "text": "<rule.followGatePrompt>",
               "buttons": [
                 {
                   "type": "postback",
                   "title": "Verify & Unlock Link",
                   "payload": "FOLLOW_GATE:<ruleId>:<commentId>"
                 }
               ]
             }
           }
         }
       }
       ```
     - **Step 2 (Handle `messaging` Postback Webhook):**
       - When user taps `"Verify & Unlock Link"`, Meta fires `entry[].messaging[].postback` with `sender.id` (`IGSID`) and `payload = "FOLLOW_GATE:<ruleId>:<commentId>"`.
       - Consent is now granted! Query:
         `GET https://graph.instagram.com/v21.0/{IGSID}?fields=is_user_follow_business,username&access_token={TOKEN}`
       - If `is_user_follow_business === true`: Send the unlocked `dmText` + `web_url` buttons to `{ recipient: { id: IGSID } }`, increment `followGatePassed` & `dmsSent`.
       - If `false`: Send `{ recipient: { id: IGSID }, message: { attachment: button template with rule.notFollowingMessage + Postback "I'm Following — Check Again" (same payload) } }`.

### B. Story Reactions & Story Replies → DM
When webhook receives `entry[].messaging[]`:
- Ignore `message.is_echo === true` (never trigger on creator's own outgoing messages!).
- **Story Reply / Reaction:** Check if `messaging.message?.reply_to?.story` exists!
  - Extract `text = messaging.message.text ?? ''` and `senderId = messaging.sender.id`.
  - Match enabled rules for `igAccountId` where `triggerType === 'story_reply'` (`any` or keyword match).
  - Reply directly to `{ recipient: { id: senderId } }`.
- **DM Keyword Trigger:** If `messaging.message?.text` (without `reply_to.story`), match `triggerType === 'dm_keyword'` rules and reply to `{ recipient: { id: senderId } }`.

### C. Meta Rate-Limit & Error Handling
- **Private Reply Limit:** Meta enforces **750 calls/hour** per account. Track `adapters.incrementCounter("dm:" + igUserId, 3600)`.
- **On HTTP `429` or Meta Error Codes `4`, `32`, `613`:**
  - Stage 1 (Workers): Retry via exponential backoff (up to 3 attempts) or defer; log error if exhausted.
  - Stage 2 (Hostinger BullMQ): Re-enqueue job with `delayMs: 120_000` (2 minutes) — Meta allows **7 full days** to answer a comment via Private Reply, so pacing viral spikes across hours preserves 100% of leads safely!

---

## 5. Content Publishing Scheduler (`services/scheduler.ts`)
Runs every minute via Cron:
1. Select `scheduled_posts` where `status = 'scheduled'` and `scheduledAt <= now` (limit 10 per tick). Atomically mark `status = 'publishing'`.
2. Generate short-lived public HTTPS URLs from Cloudflare R2 (`https://media.sprintdm.site/{r2Key}`).
3. **Create IG Media Container:**
   - Image: `POST https://graph.instagram.com/v21.0/{igUserId}/media` with `{ image_url, caption }`
   - Reel: `POST https://graph.instagram.com/v21.0/{igUserId}/media` with `{ media_type: 'REELS', video_url, caption }`
   - Carousel: Create child containers (`is_carousel_item: true`), then parent `media_type: 'CAROUSEL'`.
4. **Poll Container Status:** For Reels/Carousels, poll `GET https://graph.instagram.com/v21.0/{creationId}?fields=status_code,status` (every 5s, up to 60s) until `status_code === 'FINISHED'`. (If still `IN_PROGRESS` on Stage 1 Worker timeout limits, re-check on next minute's Cron tick!)
5. **Publish:** `POST https://graph.instagram.com/v21.0/{igUserId}/media_publish` with `{ creation_id }`.
6. **Cleanup & Rule Attach:**
   - Update `status = 'published'`, `igMediaId = result.id`.
   - If `autoAttachRuleId` is set, bind `automation_rules.mediaId = result.id`.
   - **Delete all R2 objects** (`r2KeysJson`) immediately so R2 storage stays near \$0!
7. On failure, increment `retryCount` (max 3 retries, else mark `status = 'failed'` with `errorMessage`).
