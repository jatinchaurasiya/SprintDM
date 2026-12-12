# 07 — UI/UX Root Audit and Redesign Record

Date: 2026-12-12. Scope: `apps/web` (React PWA) plus the public Link-in-Bio page
served by `apps/api/src/routes/bio.ts`. Backend contracts, routes, query keys,
mutation payloads and handlers are unchanged.

## Codebase read (pre-flight)

Monorepo (`pnpm`): `apps/web` (Vite + React 19 + react-router + TanStack Query,
PWA), `apps/api` (Hono on Cloudflare Workers or Node/VPS via adapters, Drizzle
SQLite/D1, Meta Graph API, Dodo Payments), `packages/shared` (Zod schemas and
plan policies). Docs 01 to 06 describe the intended system; docs/04 is the
frontend spec (mobile bottom nav fallback, 60-second setup, live previews).

Web routes on arrival: `/login`, `/dashboard`, `/automations`, `/scheduler`,
`/bio`, `/analytics`, `/billing`. Unauthenticated users always land on `/login`;
there is no marketing route. The public creator page `/u/:slug` is server-rendered
HTML from the API, not part of the SPA.

The working tree arrived dirty with an unfinished Astryx migration (packages
installed, pages half-converted, `pnpm --filter @sprintdm/web build` failing with
17 type errors). That migration is the work this record completes, not a separate
change to revert.

## Hallmark pre-flight

- Existing system: Tailwind zinc/violet utilities (committed code) plus the
  half-finished Astryx layer in the working tree. No `design.md`, no `.hallmark/`.
- Brand material supplied by the owner: four logo variations (ribbon-S mark,
  horizontal lockup, app-icon tile, speed-D lockup) in electric violet on near-black.
  The gradient lives only inside the mark itself; UI surfaces use one solid accent.
- Product: Instagram comment/story to DM automation for creators, free tier plus
  one-time Creator Unlimited ($29, plan id `lifetime`).
- Genre: modern-minimal. Scope: app screens (no hero stage per screen; the login
  page carries the first-screen composition).

**Hallmark · v2.0.0**

- **Redesign** · full · 7 routes (login + 6 app screens) + public bio page
- **Before** · non-compiling Astryx conversion · token-free zinc/violet utilities in the committed code · cards inside cards, raw `<div>` layout, fake form defaults
- **Keeps** · every route, link, field, handler, mutation payload and API call · $0 / $29 pricing facts and plan limits from `packages/shared` · the four supplied logo variations
- **Files** · edit: all web pages, Layout, BrandLogo, theme source, index.css, index.html, vite.config, bio public route, shared bio defaults · create: this file · delete: none
- **Theme** · brand · ink-violet `#612DF5` accent on near-black `#0B0C14` (dark) and tinted paper (light), Figtree via Astryx neutral extended
- **Shape** · app shell (SideNav + TopNav, AppShell mobile nav) · login: two-region first screen, headline + one sentence + sign-in card
- **Signature** · the rule preview on login and the DM preview in the automations builder, built from the real fields
- **Copy** · rewritten under SlopMonster rules (direct claims, no hype words, no em dashes); numbers only from plan policy code

## Findings (root audit)

Severity: P0 blocks build or use, P1 harm task completion, P2 polish/consistency.

| # | Sev | Finding | Evidence |
|---|-----|---------|----------|
| F1 | P0 | Web app does not compile. Invented Astryx props: `Badge variant="accent"`, `TextInput icon/maxLength`, `FileInput variant`, `gap={2.5}`, `align="baseline"`, `Text color="error"`, theme token `--color-focus`. | `tsc` output 2026-12-12, 17 errors |
| F2 | P0 | Builder ships pre-filled fake data (rule name "Reel Guide DM", keywords, a `sprintdm.site` button URL). One click saves junk rules. | AutomationsPage initial state |
| F3 | P1 | Card inside card in four places: DM preview, Follow-Gate block, bio link rows, bio preview. | AutomationsPage, BioPage |
| F4 | P1 | Raw `<div>/<button>/<input>` layout and controls bypass the component system: login frame, media picker, scheduler datetime field, bio link rows, analytics bars. | LoginPage, AutomationsPage, SchedulerPage, BioPage, AnalyticsPage |
| F5 | P1 | Bio preview ignores the saved theme (accent/bg/card/text never applied), so creators approve a page they will not get. Public page also has no focus style, no reduced-motion guard, an emoji badge and a bare unstyled 404. | BioPage preview; api bio.ts |
| F6 | P1 | Same Instagram instruction banner shown permanently on Automations and duplicated on Dashboard and login. It taxes every visit. | AutomationsPage Banner |
| F7 | P1 | Billing copy contradicts code: "90-day analytics" while plan policy allows 365 days; selector only offers 7/30/90. | BillingPage vs PLAN_POLICIES |
| F8 | P2 | Login shows the brand four times (header, left speed lockup, card app-icon + wordmark, preview). Screen budget blown: 20-word lede, three checkmark rows, a preview card. | LoginPage |
| F9 | P2 | Duplicate page titles: TopNav renders the page name, each page renders its own H1. | Layout + every page |
| F10 | P2 | Decorative status dots and duplicated status (dot + badge + text) on login preview and scheduler rows; middle-dot meta strings on rule cards. | LoginPage, SchedulerPage, AutomationsPage |
| F11 | P2 | Celebratory toasts for effects already visible on screen (rule saved/enabled/deleted, post scheduled, bio saved). | all mutations |
| F12 | P2 | Hand-rolled chart uses `<div>` bars with inline heights and `title` tooltips only; keyboard and screen-reader users get nothing. | AnalyticsPage |
| F13 | P2 | iOS install tip and message-access banner reset on every reload (dismissal not persisted). | Layout, AutomationsPage |
| F14 | P2 | Copy tells: em dashes in titles/manifest, the word "unlocked", "Creator Unlimited ($29)" repeated as a link label, emoji in the free DM footer and public badge. | index.html, vite.config, AnalyticsPage, shared constants, bio.ts |
| F15 | P2 | `pnpm-workspace.yaml` still contains placeholder strings ("set this to true or false") for `allowBuilds`, which breaks fresh installs of native/Astryx packages. | pnpm-workspace.yaml |
| F16 | P2 | Theme surfaces are the neutral grey ramp (`#1b1b1b` body) with no relation to the brand tile (`#0B0C14`); light mode text is pure black/white. | sprintdmTheme.ts |
| F17 | P2 | Public URL shown as `/u/:slug` on the API domain while docs promise `sprintdm.site/@username`. Working URL kept; label now states the real path. Domain routing is an infra task, not UI copy. | BioPage, docs/04 |
| F18 | P1 | Dashboard trigger labels keyed `comment`/`story_reply`, but the DB enum is `comment_dm`/`story_dm`, so recent activity rendered raw enum values. | DashboardPage vs schema.ts recentActivityLogs |

## What the redesign changes

1. Theme rebuilt from brand tokens: violet-tinted surfaces both modes, dark body
   matches the logo tile, solid accent only (gradient stays inside the supplied mark).
2. All pages rebuilt on Astryx components (no raw divs/inputs except the logo SVG
   asset and dynamic chart bar heights through component `style`), correct props
   per `astryx component` docs, `astryx doctor` clean.
3. Composition fixes: stats as one unframed band, previews without nested cards,
   step-headed builder sections, one status signal per row.
4. Copy rewritten and machine-checked with SlopMonster's `deslop.py`.
5. Logo system applied by job: horizontal lockup in the login header, app-icon
   tile on the sign-in card and PWA icon, ribbon mark in nav and previews,
   speed lockup on the public bio badge and its editor preview.
6. Public bio page restyled with focus-visible, reduced-motion, sanitised hex
   colours, an empty-links state and a branded 404. Click tracking unchanged.

## Verification (run 2026-12-12)

- `pnpm --filter @sprintdm/web build` passes (typecheck + vite + PWA generate).
- Repo `pnpm typecheck` passes for shared, api and web.
- `pnpm --filter @sprintdm/api test`: 18/18 pass (bio public page, billing,
  automation, crypto suites).
- `pnpm exec astryx doctor --built src` in `apps/web`: 0 fail. One accepted
  warning, `built-astryx-purity` (72 findings): lucide-react is the single icon
  library in page code (Astryx custom-icon docs sanction passing SVG components),
  the logo and Google glyphs are supplied brand artwork, the colour input sits
  in Astryx `Field` because Astryx has no colour control, the external-link
  `<a>` lives inside the router link component itself, and Tailwind token
  utilities are the sanctioned styling path per AGENTS.md.
- Hallmark `sloplint --render --url http://localhost:5173/login` (genre
  modern-minimal, scope app): render tier ran at 1280/1440/1920/375. Hand-written
  sources produce 0 FAIL and 3 REFLEX, all Astryx-internal control metrics
  (26b active/disabled states and 39b segmented-control height live in the
  component library, not page CSS). The 1,085 reported FAILs are all gate 48
  inside the generated Astryx theme file (`src/themes/sprintdm.css`): Astryx
  emits token blocks under `@scope ([data-astryx-theme])`, which the static
  tier does not recognise as a token block. Every FAIL names that generated
  file; no hand-written file is implicated. The logo gradient is confined to
  the supplied brand artwork (gate 80 guard: the user's logo); UI surfaces are
  solid tokens only.
- SlopMonster `deslop.py` over 790 words of extracted interface copy: 5/5 clean
  after rephrasing two menu-path sentences into step chains. The optional
  second-model pass was not completed: no rival CLI (claude/codex/gemini) is
  installed on this machine.
- Screenshots: login desktop/phone, dashboard (dark, light, phone), automations
  list + builder, scheduler, bio editor, analytics, billing, and the public
  `/u/demo.creator` page, captured against the local wrangler API with the dev
  login and seeded local-only demo data. Visual defects found and fixed from
  these: phone TopNav overlap (brand/selector collision at 390px), empty bottom
  half on desktop login, sign-in card below the fold on phones, and overly long
  bio link switch labels.

## Left for the owner

- Domain routing for public pages (`sprintdm.site/@username` per docs/04) is an
  infra task; the UI labels the working API path `/u/:slug`.
- A calendar view for the scheduler (docs/04) is not built; the queue list and
  `DateTimeInput` cover scheduling. Auto-attach-rule on publish is a backend
  feature, not introduced here.
- Rule editing (only create/toggle/delete exists) and link drag-reorder in the
  bio editor remain backend/product work; no fake controls were added.

## Addendum: login redesign v2 (unslop pass, 2026-12-12)

The first login pass was correct but quiet to a fault: the supplied logo sat at
52px with no wordmark, so the deployed old build (lightning emoji tile) read as
"no logo". The login was rebuilt with the unslop skill (heydamir/unslop):
direction "fast, exact, blunt", world "the DM thread at night". One bright
element: the ribbon mark at 112px on the brand side, flat with no glow. Chrome
went quiet: neutral surfaces, hairlines, one solid violet primary (Continue
with Instagram), Google and email secondary. Copy lost its trailing periods and
the "How a rule runs" card became a real DM preview built from the rule fields.
Segmented labels shortened ("Sign up") so nothing truncates at 390px.

Deployment note: Cloudflare Pages project `sprintdm-web` has no Git provider,
so pushes do not deploy. Ship with
`pnpm --filter @sprintdm/web build` then
`pnpm --filter @sprintdm/api exec wrangler pages deploy ../web/dist --project-name sprintdm-web`.

## Addendum: dark system rebuild (unslop + Hallmark, 2026-12-12)

Owner feedback: dark mode read as muddy — surfaces one step apart, translucent
status washes, two competing violet primaries, tiny stat labels, a floating
rounded shell panel. Fixed at the system level, not per page:

- Theme tokens rebuilt as a neutral graphite ramp (body `#0A0A0C`, surface
  `#121215`, card `#17171B`, popover `#1C1C21`, muted `#202027`) with hairline
  borders at 8%/15% and stronger field edges. Violet survives only as accent.
  Semantic muted surfaces are solid deep tones. Radii tightened (8/12/16) and
  heading weights capped at 600. Non-colour tokens are single values, never
  `light-dark()` tuples (browsers drop those).
- Shell flattened (`AppShell variant="surface"`), sidebar "New rule" demoted
  to secondary so each screen has exactly one violet primary.
- Persistent guidance moved from status `Banner`s to a shared quiet `Notice`
  (hairline card, colour only on the icon) on Dashboard and Automations.
- Dashboard stats: 14px labels, weight-500 figures, hairline column dividers,
  comparison notes from real totals.
- Focus: the global `:focus-visible` rule now excludes Astryx controls, which
  draw their own ring — no more doubled rings.

Verified by screenshots (dark, light, warning state, login) against the local
API, Hallmark render sweep (0 FAIL in hand-written code as before), Astryx
doctor 0 fail, API tests 18/18.

## Addendum: Link-in-Bio themes + public page rebuild (unslop + Hallmark, 2026-12-12)

The public page was a bare centred column and, because the API worker had not
been redeployed, still served the pre-redesign template (emoji badge included).
Rebuilt end to end:

- Six preset themes adapted from Hallmark's catalog characters — Ink
  (graphite/violet), Paper (cool cobalt paper), Editorial (warm stock, serif
  heads, green), Dusk (slate navy), Forest (deep green), Mono (black/white,
  sharp, monospace) — defined once in `packages/shared` (`BIO_THEME_PRESETS`:
  colours, radius, heading face, colour scheme) and resolved at render time.
- Schema gains `theme.preset` (default `ink`, backward compatible with stored
  themes). Presets are available on every plan; custom accent colours stay a
  Creator Unlimited feature, enforced server-side (free saves store the
  preset palette).
- Public template rebuilt: 480px column, 96px avatar with accent ring +
  offset hairline, 24px name in the preset face, quiet bio, 56px left-aligned
  link rows with arrow affordance, preset radius, focus-visible rings,
  reduced-motion guard, speed-mark badge. Colours sanitised against the
  preset as fallback; Mono inverts button text automatically.
- Editor: preset `Selector` for all plans plus a WYSIWYG preview painted in
  the actual preset colours/radius/face, replacing the theme-blind preview.
- Both deploys shipped: API worker (`wrangler deploy`) and Pages. Verified
  live on an existing creator page and locally in all six presets.
