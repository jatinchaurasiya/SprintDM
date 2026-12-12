# SprintDM — Production Build Specification

**SprintDM** is a creator-first, Pure Web / PWA Instagram automation platform built to eliminate monthly SaaS taxes (like ManyChat). Creators connect their Instagram Creator/Business account in 60 seconds with zero downloads and zero technical setup.

## Product Scope (v1.0 Production Launch)
1. **Comment-to-DM Automation:** Keyword-triggered (or Any-Comment) public reply variations + instant private DM with links/buttons.
2. **2-Step Follow-Gate:** Verifies `is_user_follow_business` after user tap consent before unlocking exclusive links.
3. **Story Reactions & Story Replies → DM:** Instant automated DM replies when someone reacts or replies to a Story.
4. **Content Scheduler:** Calendar scheduling for Posts & Reels via ephemeral **Cloudflare R2** staging.
5. **Creator Link-in-Bio (`sprintdm.site/@username`):** Edge-served creator profile page with click analytics.
6. **Multi-Account Support & Analytics:** Switch Instagram Creator/Business accounts, view daily/rule CTR, DMs sent, and Follow-Gate conversion rates.
7. **Freemium + One-Time / Simple Pricing (Dodo Payments):**
   - **Free Starter (\$0):** 1 IG account, 2,500 DMs/mo, 15 scheduled posts/mo, basic Link-in-Bio, *"Sent via SprintDM"* DM footer.
   - **Creator Unlimited (\$29):** 2–3 IG accounts, Unlimited DMs & Scheduled Posts, Follow-Gate, Any-Post trigger, custom Link-in-Bio, full analytics, no branding.

---

## Architecture Strategy: Zero-Cost Launch → Zero-Rewrite VPS Scale
This project is deliberately architected using **Hono (TypeScript)** + **Drizzle ORM (SQLite)** + **React/Vite PWA** so it deploys across two seamless stages with **95%+ identical code**:

- **Stage 1 (Launch, \$0/month):**
  - Frontend PWA: **Cloudflare Pages** (`app.sprintdm.site`)
  - Backend API & Webhooks: **Cloudflare Workers** (`api.sprintdm.site`)
  - Database: **Cloudflare D1** (SQLite) using hourly analytics rollups (fits ~1.2M–1.5M DMs/month inside the Free Tier)
  - Ephemeral Media (Scheduled Reels): **Cloudflare R2** (10 GB free, \$0 egress, auto-deleted post-publish)
- **Stage 2 (Compounding Scale, ~\$6–\$7/month Fixed on Hostinger KVM 2 VPS):**
  - Frontend PWA & R2 Media stay on **Cloudflare Pages + R2 (\$0)**.
  - Backend Hono API + SQLite (or Postgres) + **Redis/Valkey (BullMQ)** move to **Hostinger KVM 2** (Mumbai DC, 2 vCPU / 8 GB RAM / 8 TB traffic).
  - Switch `api.sprintdm.site` DNS in Cloudflare to point to the VPS IP—**zero Meta webhook URL changes, zero creator re-logins**.

---

## Specification Index (For AI Agents & Developers)

Read and execute these specification documents in order:

| File | Purpose |
| :--- | :--- |
| [docs/01-ARCHITECTURE-AND-INFRA.md](docs/01-ARCHITECTURE-AND-INFRA.md) | Monorepo structure, runtime adapters (`Workers` vs `Node/Bun`), security, env vars, Stage 1 deploy & Stage 2 Hostinger migration runbook. |
| [docs/02-DATABASE-SCHEMA.md](docs/02-DATABASE-SCHEMA.md) | Complete Drizzle ORM SQLite/D1 schema, indexes, idempotency table, hourly analytics rollups, and migration commands. |
| [docs/03-META-API-AND-AUTOMATION-ENGINE.md](docs/03-META-API-AND-AUTOMATION-ENGINE.md) | Instagram Login OAuth flow, token encryption & Day-45 refresh, Webhook HMAC verification, Comment-to-DM, 2-Step Follow-Gate, Story DM, Content Publishing, and Meta rate-limit protection. |
| [docs/04-FRONTEND-PWA-AND-UX.md](docs/04-FRONTEND-PWA-AND-UX.md) | React + Vite + Tailwind + shadcn/ui PWA routes, manifest/service worker, mobile-first creator UX, live DM previewer, and Link-in-Bio public route. |
| [docs/05-PAYMENTS-LAUNCH-AND-APP-REVIEW.md](docs/05-PAYMENTS-LAUNCH-AND-APP-REVIEW.md) | Dodo Payments integration (`standardwebhooks`), Meta Business Verification & App Review screencast checklist, Legal/Data Deletion endpoints, and production monitoring. |
| [docs/06-BUILD-TASKS.md](docs/06-BUILD-TASKS.md) | Step-by-step executable build backlog (Phases 1–5) designed for AI coding agents to ship production code with verification gates. |

## How to Prompt an AI Agent Using This Repo
> *"Read `README.md`, `docs/01-ARCHITECTURE-AND-INFRA.md`, and `docs/02-DATABASE-SCHEMA.md`, then implement Phase 1 from `docs/06-BUILD-TASKS.md`. Verify typecheck, tests, and local dev startup before finishing."*
