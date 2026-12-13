# 08 — Instagram OAuth switch: Unified Login → legacy Instagram Login

Date: 2026-12-13. Status: **executed 2026-12-13** — secrets set, config deleted,
live `/api/ig/connect` verified 302 → `instagram.com/oauth/authorize`
(client_id 1590964776109557), headless click-through lands on Instagram login.
Remaining: owner's tester reconnect + dashboard webhook Test events.

## Why

The SprintDM Meta app (`1182390494303744`) is a newer app: Meta forces
Unified Login (Facebook Login for Business via `config_id`). That dialog
presents business-portfolio + Instagram-account selection, and the active
configuration also demands an ad account — blocking creators without one.

The older FluxDM app (`862588729467085`, Business type) predates the cutoff:
its **API setup with Instagram login** panel is still active (legacy banner,
not the "not available for newer apps" block). That flow is direct
`instagram.com/oauth/authorize` consent — no Facebook, no portfolio, no ad
account. The codebase already implements it as Mode 2 in
`apps/api/src/services/meta-oauth.ts` (`exchangeStandaloneInstagramToken`),
selected automatically when `META_LOGIN_CONFIG_ID` is absent.

## Order matters — do not reorder

Webhook signature verification uses `META_APP_SECRET`. Changing secrets
before the FluxDM webhook subscription exists breaks live webhook delivery.
Do the dashboard steps first, set all secrets in one sitting, test, then
delete the config id last.

## Step 1 — FluxDM dashboard (developers.facebook.com, app 862588729467085)

1. **Rename to SprintDM:** App settings → Basic → App name `FluxDM` →
   `SprintDM`; upload the SprintDm icon (`apps/web/public/icon.svg` artwork /
   `android-chrome-512x512.png`). Save, then in the Instagram login panel
   click **Sync app name** (renames `FluxDM-IG`). The consent screen shows
   this name.
2. **Redirect URI:** Instagram → API setup with Instagram login → Business
   login settings → add exactly `https://api.sprintdm.site/api/ig/callback`.
3. **Tester role:** App roles → Roles → add the owner's Instagram account
   as Instagram Tester (required to test in Development mode).
4. **Webhooks:** same panel → Configure webhooks →
   Callback URL `https://api.sprintdm.site/webhooks/meta` (the Hono route is
   `/webhooks/meta` — GET verify + POST events), verify token identical to
   the worker's `META_WEBHOOK_VERIFY_TOKEN`, subscribe `comments`,
   `messages` and `messaging_postbacks` (Follow-Gate).

## Step 2 — Worker secrets (one sitting, apps/api)

```bash
pnpm exec wrangler secret put INSTAGRAM_APP_SECRET   # FluxDM IG app secret (Show button)
pnpm exec wrangler secret put META_APP_SECRET        # FluxDM app (862588729467085) secret
printf '1590964776109557' | pnpm exec wrangler secret put INSTAGRAM_APP_ID
printf '862588729467085' | pnpm exec wrangler secret put META_APP_ID
pnpm exec wrangler secret list   # confirm names; values never printed
```

Type secrets at the prompts — never paste them into chat or shell history.

## Step 3 — Flip the switch (last)

```bash
pnpm exec wrangler secret delete META_LOGIN_CONFIG_ID
```

Absent `metaLoginConfigId` selects Mode 2 everywhere: authorize URL,
token exchange, and the `ig_refresh_token` cron.

## Step 4 — Verify

1. `curl -sI https://api.sprintdm.site/api/ig/connect` → `location:` starts
   `https://www.instagram.com/oauth/authorize?client_id=1590964776109557`.
2. Incognito: app.sprintdm.site → Continue with Instagram → Instagram
   consent screen (app named SprintDM) → approve → lands on
   `/dashboard?connected=<username>`. Existing account row updates in place;
   rules and bio page are preserved.
3. Dashboard webhook **Test** event for `comments` → accepted (200), not a
   signature error. Then a real test comment triggers a DM.

## Rollback

Restore the four SprintDM-app secret values and re-put
`META_LOGIN_CONFIG_ID=2392612581490365` (or the intended Unified config).
Mode 1 code is untouched. Reconnect accounts after any rollback.

## Known trade-offs

- Legacy setup gets no new Meta features; everything SprintDm uses
  (comments, messages/story replies, publishing) is core legacy support.
  No sunset date announced.
- App Review for Advanced Access on the four `instagram_business_*`
  permissions is still required on FluxDM before public creators can
  connect; keep FluxDM in Development mode until approved.
- The SprintDM Unified app remains available as fallback.
