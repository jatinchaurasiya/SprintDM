# 05 — Dodo Payments, Meta App Review & Production Launch Checklist

---

## 1. Dodo Payments Integration (`apps/api/src/services/dodo.ts`)

### Product Configuration in Dodo Dashboard
1. Create a **One-Time Digital Product** (`Creator Unlimited — $29`) — or Annual if preferred.
2. Set tax configuration to **Tax Exclusive** so regional VAT/GST (including 18% India GST) is calculated cleanly at checkout rather than eating into your \$29 margin.
3. Configure checkout success redirect: `https://app.sprintdm.site/billing?success=1`.
4. Create Webhook endpoint pointing to: `https://api.sprintdm.site/webhooks/dodo` and copy `DODO_WEBHOOK_SECRET` (`whsec_...`).

### Webhook Verification & Fulfillment (`POST /webhooks/dodo`)
1. Read **raw body text** before JSON parsing.
2. Extract Standard Webhooks headers: `webhook-id`, `webhook-timestamp`, `webhook-signature`.
3. Verify signature with `new Webhook(env.DODO_WEBHOOK_SECRET).verify(rawBody, headers)`. Return `401` if invalid.
4. Check idempotency: insert `dodo:${webhookId}` into `processed_events`. If already processed, return `200`.
5. Extract `userId = event.data.metadata?.user_id`:
   - On `payment.succeeded`:
     - Insert into `payments` table (`status = 'succeeded'`).
     - Update `users SET plan = 'lifetime', dodoCustomerId = ..., dodoPaymentId = ..., upgradedAt = now WHERE id = userId`.
     - Invalidate cached user plan/rules.
   - On `refund.succeeded` or `dispute.opened`:
     - Update `payments.status = 'refunded'` (or `'disputed'`).
     - Downgrade `users SET plan = 'free'` immediately and disable Lifetime-only rule flags (`requireFollowGate`, `mediaId IS NULL` global rules) cleanly.

---

## 2. Meta Business Verification & App Review Checklist

Before external creators can log in, your Meta App **must** pass App Review for all 4 permissions (`instagram_business_basic`, `instagram_business_manage_comments`, `instagram_business_manage_messages`, `instagram_business_content_publish`).

### Mandatory Compliance Endpoints (Host Publicly on `api.sprintdm.site` / `sprintdm.site`)
- **Privacy Policy (`GET /privacy`):** Explains what IG data is stored (username, IGSID, encrypted access token, rule configs, aggregated counts), how it is used, and how to request deletion.
- **Terms of Service (`GET /terms`):** Clear acceptable use policy (anti-spam compliance with Meta rules).
- **Meta Data Deletion Callback (`POST /webhooks/meta/data-deletion`):**
  - Parses Meta's `signed_request` (HMAC-SHA256 verified with `META_APP_SECRET`).
  - Deletes/revokes the creator's `ig_accounts` row and schedules full cleanup.
  - Returns JSON required by Meta: `{ "url": "https://sprintdm.site/deletion-status?id=<code>", "confirmation_code": "<code>" }`.

### App Review Screencast Guide (Record 1 Clean Loom/Screen Recording per Permission)
1. **`instagram_business_basic`:** Show creator clicking *"Continue with Instagram"*, approving consent screen, and seeing their `@username` + recent Reels loaded inside SprintDM.
2. **`instagram_business_manage_comments`:** Show creator creating a `GUIDE` keyword rule -> test user commenting `GUIDE` on a Reel -> SprintDM posting public reply *"Sent! Check DM 👇"* visible on Instagram.
3. **`instagram_business_manage_messages`:** Show the same test comment triggering the automated DM inside the test user's Instagram inbox, plus tapping the Follow-Gate button and receiving the link DM.
4. **`instagram_business_content_publish`:** Show creator uploading an image/Reel in SprintDM Scheduler -> scheduling it -> showing the published post appearing live on the Instagram test account.

---

## 3. Production Launch & Reliability Checklist

- [ ] **TLS & Domain Routing:** `app.sprintdm.site`, `api.sprintdm.site`, `media.sprintdm.site`, `sprintdm.site` proxied through Cloudflare with Strict SSL.
- [ ] **Health Check (`GET /health`):** Verifies DB read connectivity (`SELECT 1`). Monitor every 5 mins via UptimeRobot / BetterStack (free tier) with email/Telegram alerts.
- [ ] **Error Monitoring:** Structured JSON logs (`requestId`, `route`, `igUserId`, `errorCode`) + Discord/Telegram webhook alert on unhandled `500` or Meta `190` / `429` spikes.
- [ ] **R2 Lifecycle Rule:** Verify 24-hour auto-expiration rule is active on `sprintdm-media` bucket so orphan failed uploads never accumulate storage bills.
- [ ] **Automated DB Backup (Stage 2 VPS):** Daily `sqlite3 .backup` compressed and uploaded to private `sprintdm-backups` R2 bucket.
- [ ] **Smoke Test on Live Meta Test User:** Test full end-to-end flow: Connect IG → Create Rule with Follow-Gate → Comment on Reel → Verify DM & Follow-Gate → Schedule Post → Publish → Test \$29 Dodo sandbox checkout → Verify instant upgrade!
