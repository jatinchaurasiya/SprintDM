# 01 — Architecture & Infrastructure Specification

## 1. Core Architectural Principle: Write Once, Run Anywhere (Stage 1 → Stage 2)
SprintDM uses **TypeScript + Hono + Drizzle ORM (SQLite)** so the **exact same business logic** deploys on **Cloudflare Workers + D1 (Stage 1: \$0/mo)** and migrates cleanly to a **Hostinger KVM 2 VPS + Bun/Node + SQLite/Redis (Stage 2: ~\$6–\$7/mo fixed)** without rewriting API routes or frontend code.

### Technology Stack
- **Monorepo Tooling:** `pnpm` workspaces + `TypeScript` (strict mode)
- **Frontend PWA (`apps/web`):** React 18+, Vite, TypeScript, Tailwind CSS, shadcn/ui, TanStack Query, `vite-plugin-pwa`
- **Backend API (`apps/api`):** Hono, Zod (`@hono/zod-validator`), Drizzle ORM (`drizzle-orm`), `standardwebhooks` (Dodo verification), Web Crypto API (`crypto.subtle` — works natively on both Cloudflare Workers and Node 20+/Bun)
- **Media Staging:** Cloudflare R2 (via S3-compatible presigned URLs `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`, works identically from Workers and VPS)
- **Shared Package (`packages/shared`):** Zod schemas, shared TypeScript types, plan limit constants (`FREE_MONTHLY_DM_LIMIT = 2500`, `FREE_MONTHLY_POST_LIMIT = 15`, etc.)

---

## 2. Monorepo Directory Structure

```text
SprintDM/
├── package.json
├── pnpm-workspace.yaml
├── tsconfig.base.json
├── .env.example
├── README.md
├── docs/                                # Specification files
├── packages/
│   └── shared/
│       ├── package.json
│       └── src/
│           ├── constants.ts             # Plan limits, Meta API version, URLs
│           ├── schemas.ts               # Shared Zod request/response schemas
│           └── types.ts
├── apps/
│   ├── api/
│   │   ├── package.json
│   │   ├── wrangler.toml                # Stage 1 Cloudflare Worker + D1 + R2 config
│   │   ├── drizzle.config.ts
│   │   ├── Dockerfile                   # Stage 2 Hostinger VPS container
│   │   ├── docker-compose.yml           # Stage 2 API + Redis (Valkey)
│   │   └── src/
│   │       ├── app.ts                   # Portable Hono app factory (routes + middleware)
│   │       ├── entries/
│   │       │   ├── worker.ts            # Stage 1 entrypoint (Cloudflare Workers + Cron)
│   │       │   └── server.ts            # Stage 2 entrypoint (Bun/Node + node-cron + BullMQ)
│   │       ├── adapters/
│   │       │   ├── types.ts             # QueueAdapter, CacheAdapter, DbAdapter interfaces
│   │       │   ├── worker-adapters.ts   # CF Workers execution (ctx.waitUntil + Cache API)
│   │       │   └── vps-adapters.ts      # Hostinger VPS execution (BullMQ + Redis)
│   │       ├── db/
│   │       │   ├── schema.ts            # Drizzle SQLite schema
│   │       │   ├── index.ts             # DB client factory (D1 vs better-sqlite3/bun:sqlite)
│   │       │   └── migrations/
│   │       ├── lib/
│   │       │   ├── crypto.ts            # AES-256-GCM token encryption + Meta HMAC verify
│   │       │   ├── jwt.ts               # HttpOnly session cookie signing/verification
│   │       │   ├── r2.ts                # R2 upload/presigned URL/delete helpers
│   │       │   └── rate-limiter.ts      # Meta 750/hr private reply & 200/hr BUC safety guard
│   │       ├── services/
│   │       │   ├── meta-oauth.ts        # Instagram Login OAuth + Day-45 refresh
│   │       │   ├── meta-graph.ts        # Graph API client (DM, Comment Reply, Media Publish)
│   │       │   ├── automation.ts        # Keyword matching, Follow-Gate, Story DM engine
│   │       │   ├── scheduler.ts         # R2 media -> IG container -> publish -> delete R2
│   │       │   └── dodo.ts              # Dodo Payments webhook & license activation
│   │       └── routes/
│   │           ├── health.ts
│   │           ├── auth.ts              # Email magic link / Google or IG Login session
│   │           ├── ig-accounts.ts
│   │           ├── rules.ts
│   │           ├── scheduler.ts
│   │           ├── bio.ts               # Public Link-in-Bio JSON + HTML SSR route
│   │           ├── analytics.ts
│   │           ├── billing.ts
│   │           └── webhooks.ts          # /webhooks/meta + /webhooks/dodo
│   └── web/
│       ├── package.json
│       ├── vite.config.ts               # Includes vite-plugin-pwa
│       ├── index.html
│       └── src/
│           ├── main.tsx
│           ├── App.tsx
│           ├── lib/api.ts               # Typed fetch wrapper with credentials: 'include'
│           ├── components/
│           └── pages/
```

---

## 3. Portable Adapter Interfaces (`apps/api/src/adapters/types.ts`)

Business logic inside `services/` **MUST NEVER** import Cloudflare-specific globals (`caches`, `D1Database`) or Node-specific packages (`bullmq`, `ioredis`) directly. Instead, inject `RuntimeContext`:

```typescript
export interface QueueJob {
  type: 'PROCESS_COMMENT' | 'PROCESS_POSTBACK' | 'PROCESS_STORY_EVENT' | 'SEND_PUBLIC_REPLY';
  payload: Record<string, unknown>;
  delayMs?: number;
}

export interface RuntimeAdapters {
  /** Enqueue async work (Stage 1: ctx.waitUntil / Queue; Stage 2: BullMQ on Redis) */
  enqueue(job: QueueJob): Promise<void>;
  /** Ephemeral rule/rate-limit cache (Stage 1: CF Cache/KV; Stage 2: Redis) */
  cacheGet<T>(key: string): Promise<T | null>;
  cacheSet<T>(key: string, value: T, ttlSeconds: number): Promise<void>;
  cacheDelete(key: string): Promise<void>;
  /** Increment sliding-window counter and return new value */
  incrementCounter(key: string, windowSeconds: number): Promise<number>;
}
```

---

## 4. Security Architecture

1. **OAuth Token Encryption at Rest:**
   - Encrypt every `ig_accounts.access_token_encrypted` using **AES-256-GCM** with a 32-byte `TOKEN_ENCRYPTION_KEY` (stored as base64 in secrets) and a random 12-byte IV per record (`iv:ciphertext:tag`).
   - Implement strictly via Web Crypto `crypto.subtle` so encrypted rows migrate between Cloudflare D1 and Hostinger SQLite without re-encrypting!
2. **Webhook Authenticity:**
   - **Meta Webhooks (`POST /webhooks/meta`):** Verify `X-Hub-Signature-256` header (`sha256=<hex>`) against raw request body using `META_APP_SECRET` with constant-time comparison. Reject invalid signatures with `401`.
   - **Dodo Webhooks (`POST /webhooks/dodo`):** Verify via `standardwebhooks` using `DODO_WEBHOOK_SECRET` and raw request body before `JSON.parse`.
3. **User Sessions:**
   - Sign session tokens with HS256 JWT (`JWT_SECRET`), stored in `HttpOnly; Secure; SameSite=Lax; Domain=.sprintdm.site` cookie so `app.sprintdm.site` cleanly calls `api.sprintdm.site`.
4. **CORS Policy:**
   - Strictly allow `FRONTEND_URL` (`https://app.sprintdm.site`, plus `http://localhost:5173` in dev) with `credentials: true`.

---

## 5. Environment Variables Matrix

```dotenv
# Runtime Mode
NODE_ENV=production
RUNTIME_TARGET=cloudflare              # "cloudflare" | "vps"
APP_URL=https://app.sprintdm.site
API_URL=https://api.sprintdm.site

# Security Secrets (Generate with: openssl rand -base64 32)
JWT_SECRET=
TOKEN_ENCRYPTION_KEY=

# Meta / Instagram API with Instagram Login
# From Instagram -> API setup with Instagram login -> Business login settings
INSTAGRAM_APP_ID=
INSTAGRAM_APP_SECRET=
# From App Settings -> Basic (Webhook X-Hub-Signature-256 & Data Deletion)
META_APP_ID=
META_APP_SECRET=
META_WEBHOOK_VERIFY_TOKEN=
META_OAUTH_REDIRECT_URI=https://api.sprintdm.site/api/ig/callback
META_GRAPH_VERSION=v21.0

# Cloudflare R2 (Ephemeral Scheduled Media + DB Backups)
R2_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_BUCKET_NAME=sprintdm-media
R2_PUBLIC_BASE_URL=https://media.sprintdm.site

# Dodo Payments
DODO_API_KEY=
DODO_WEBHOOK_SECRET=
DODO_PRODUCT_ID_LIFETIME=
DODO_CHECKOUT_URL=

# Stage 2 Only (Hostinger VPS)
DATABASE_PATH=/data/sprintdm.db
REDIS_URL=redis://redis:6379
```

---

## 6. Deployment & Stage 1 → Stage 2 Migration Runbook

### Stage 1: Deploy for \$0/Month (Cloudflare Free Tier)
1. **Database:** `npx wrangler d1 create sprintdm-db` → paste `database_id` into `wrangler.toml` → run `npx wrangler d1 migrations apply sprintdm-db --remote`.
2. **R2 Media Bucket:** `npx wrangler r2 bucket create sprintdm-media` → map custom domain `media.sprintdm.site` → add a **24-hour Object Lifecycle Expiration Rule** in R2 dashboard so failed/old uploads auto-delete.
3. **Secrets:** Push `JWT_SECRET`, `TOKEN_ENCRYPTION_KEY`, `META_APP_SECRET`, `DODO_WEBHOOK_SECRET`, etc. via `npx wrangler secret put <KEY>`.
4. **API Deploy:** `pnpm --filter api deploy` → route `api.sprintdm.site`.
5. **Frontend PWA Deploy:** Connect `apps/web` to **Cloudflare Pages** (`pnpm --filter web build` → `dist/`) → custom domain `app.sprintdm.site`.
6. **Cron Triggers (`wrangler.toml`):**
   - `* * * * *`: Publish due scheduled posts (`scheduled_posts`)
   - `0 2 * * *`: Refresh IG tokens older than 40 days + clean up `processed_events` (>7 days) & `recent_activity_logs` (>30 days).

### Stage 2: Migrate to Hostinger KVM 2 VPS (When >40k req/day or >30–50 Paid Users)
**Target Hardware:** Hostinger KVM 2 (Mumbai DC, 2 vCPU, 8 GB RAM, 100 GB NVMe, 8 TB bandwidth, ~\$6–\$7/mo).
1. **Provision VPS:** Ubuntu 24.04 LTS + Docker + Docker Compose (`api` + `redis:7-alpine` with persistent volume `/data`).
2. **Export Live D1 Data:**
   ```bash
   npx wrangler d1 export sprintdm-db --remote --output=sprintdm_backup.sql
   sqlite3 /data/sprintdm.db < sprintdm_backup.sql
   sqlite3 /data/sprintdm.db "PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;"
   ```
3. **Automated Daily Backups:** Cron on VPS runs `sqlite3 /data/sprintdm.db ".backup '/tmp/backup.db'"` and uploads gzipped snapshot to a private **Cloudflare R2** bucket (`sprintdm-backups`).
4. **Start Stage 2 Stack:** `docker compose up -d` (exposes port 3000 internally behind Caddy/Nginx or Cloudflare Tunnel `cloudflared`—using Cloudflare Tunnel avoids even opening port 80/443 publicly on the VPS!).
5. **Zero-Downtime Cutover:** In Cloudflare DNS, switch `api.sprintdm.site` to point to the VPS (or Cloudflare Tunnel). **Cloudflare Pages (`app.sprintdm.site`) and R2 (`media.sprintdm.site`) do not change.** Meta webhooks continue flowing without interruption.
