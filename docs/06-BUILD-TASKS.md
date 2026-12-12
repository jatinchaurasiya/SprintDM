# 06 — Executable AI Build Roadmap (Phases 1–5)

> **Instructions for AI Agents:** Execute one Phase at a time in strict order. Do not skip tests or typechecking. After completing each Phase, run `pnpm typecheck`, `pnpm test`, and verify the local dev server starts cleanly before moving on.

---

## Phase 1: Monorepo, Database & Portable Runtime Foundation
**References:** `docs/01-ARCHITECTURE-AND-INFRA.md`, `docs/02-DATABASE-SCHEMA.md`
1. Initialize `pnpm` workspace (`package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `.env.example`, `.gitignore`).
2. Scaffold `packages/shared` with plan constants (`FREE_MONTHLY_DM_LIMIT = 2500`, `FREE_MONTHLY_POST_LIMIT = 15`, `FREE_MAX_IG_ACCOUNTS = 1`, `LIFETIME_MAX_IG_ACCOUNTS = 3`) and Zod schemas.
3. Scaffold `apps/api` with **Hono** + **Drizzle ORM (SQLite)** + `wrangler.toml`:
   - Implement `apps/api/src/db/schema.ts` matching `docs/02-DATABASE-SCHEMA.md` and generate initial Drizzle SQL migration.
   - Implement `apps/api/src/adapters/types.ts`, `worker-adapters.ts`, and `vps-adapters.ts` (including `entries/worker.ts` and `entries/server.ts`).
   - Implement `apps/api/src/lib/crypto.ts` (AES-256-GCM token encryption/decryption + Meta `X-Hub-Signature-256` verification) and `jwt.ts` (HttpOnly cookie auth middleware).
   - Implement `/health`, `/privacy`, `/terms`, and `/webhooks/meta/data-deletion`.
4. **Verification Gate:** Unit tests pass for AES-256-GCM encrypt/decrypt, Meta HMAC signature verification, and `GET /health` returns `{ ok: true }` locally via `wrangler dev`.

---

## Phase 2: Meta Instagram Login OAuth & Automation Engine
**References:** `docs/03-META-API-AND-AUTOMATION-ENGINE.md`
1. Build `services/meta-oauth.ts` & `routes/ig-accounts.ts`:
   - `GET /api/ig/connect`, `GET /api/ig/callback` (code -> short token -> 60-day long token -> `/me` -> encrypted DB save -> webhook subscription).
   - `GET /api/ig/accounts/:id/media` & `DELETE /api/ig/accounts/:id`.
   - Daily Cron task for Day-40+ token refresh and table cleanup (`processed_events`, `recent_activity_logs`).
2. Build `routes/rules.ts` with plan-tier validation (`free` vs `lifetime`) and 60s rule cache invalidation.
3. Build `routes/webhooks.ts` (`GET/POST /webhooks/meta`) + `services/automation.ts`:
   - Idempotency lock (`processed_events`), self-comment guard, keyword matcher (`exact`, `contains`, `any`).
   - Public comment reply rotation + 150/hr viral burst public-reply suppression.
   - Private Reply DM sender (text + template buttons) with Free footer injection & monthly quota check (`2,500 DMs/mo`).
   - **2-Step Follow-Gate** (`FOLLOW_GATE:` postback -> `is_user_follow_business` check -> reward or retry button).
   - **Story Reaction/Reply → DM** & **DM Keyword** triggers.
   - Atomic `daily_analytics` UPSERT rollups + `recent_activity_logs` inserts.
4. **Verification Gate:** Automated integration tests using mocked `fetch` for Meta Graph API covering: keyword match, non-match skipped with zero analytics writes, duplicate webhook idempotency, Follow-Gate pass/fail, Story reply trigger, and Free 2,500 DM quota enforcement.

---

## Phase 3: Content Scheduler (R2), Link-in-Bio & Analytics API
**References:** `docs/02-DATABASE-SCHEMA.md`, `docs/03-META-API-AND-AUTOMATION-ENGINE.md`, `docs/04-FRONTEND-PWA-AND-UX.md`
1. Implement `lib/r2.ts` using S3 presigned URLs (`@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`).
2. Build `routes/scheduler.ts` & `services/scheduler.ts`:
   - Presigned upload URL endpoint enforcing `15 posts/mo` on Free tier.
   - Cron worker picking due posts -> IG container creation -> status polling -> `media_publish` -> R2 cleanup -> optional `autoAttachRuleId` binding.
3. Build `routes/bio.ts`:
   - Authenticated editor CRUD (`GET/PUT /api/bio`).
   - Public edge route `GET /u/:slug` (HTML SSR with theme & OG tags) + `GET /u/:slug/click/:linkId` click tracking & 302 redirect.
4. Build `routes/analytics.ts` (7-day cap on Free, 30–90d on Lifetime, plus latest activity feed).
5. **Verification Gate:** Unit tests for scheduler state transitions (`scheduled` -> `publishing` -> `published` + R2 delete), bio click counting, and analytics range filtering.

---

## Phase 4: React + Vite PWA Frontend (`apps/web`)
**References:** `docs/04-FRONTEND-PWA-AND-UX.md`
1. Scaffold `apps/web` with Vite, React, TypeScript, Tailwind CSS, shadcn/ui, TanStack Query, React Router, and `vite-plugin-pwa`.
2. Build responsive shell (Mobile bottom nav + Desktop sidebar + Top IG account switcher + PWA Install Banner).
3. Implement all pages:
   - `/login` & `/onboarding` (60-sec *"Continue with Instagram"* + Creator Account guide).
   - `/dashboard` (quota meter, KPIs, recent activity feed).
   - `/automations` & `/automations/new` (visual IG post picker, keyword chips, public reply variations, Follow-Gate toggle, **live Instagram DM preview**).
   - `/scheduler` (calendar/list view, direct-to-R2 media upload with progress, auto-attach DM rule selector).
   - `/bio` (Link-in-Bio editor + live preview).
   - `/analytics` (charts for DMs sent, Follow-Gate conversion %, Bio CTR).
   - `/billing` (Free vs \$29 Unlimited comparison + checkout CTA).
4. **Verification Gate:** `pnpm --filter web build` succeeds cleanly with valid PWA manifest & service worker generated in `dist/`, and zero TypeScript/lint errors.

---

## Phase 5: Dodo Payments, Stage 2 VPS Packaging & Production Hardening
**References:** `docs/01-ARCHITECTURE-AND-INFRA.md`, `docs/05-PAYMENTS-LAUNCH-AND-APP-REVIEW.md`
1. Build `services/dodo.ts` & `routes/billing.ts` + `POST /webhooks/dodo` using `standardwebhooks`:
   - Handle `payment.succeeded`, `refund.succeeded`, `dispute.opened` with idempotency.
2. Finalize `apps/api/Dockerfile`, `docker-compose.yml` (API + Redis), and `entries/server.ts` (Bun/Node + BullMQ queue pacing for Meta `429` backoffs + `node-cron` + SQLite WAL).
3. Test Stage 2 VPS container locally via `docker compose up` to verify seamless parity with Stage 1 Cloudflare Worker.
4. **Verification Gate:** Full test suite passes across both Worker and VPS adapters (`pnpm test`), Dodo webhook signature verification tests pass, and production deploy checklist in `docs/05-PAYMENTS-LAUNCH-AND-APP-REVIEW.md` is verified.
