import { Hono } from 'hono';
import { eq, and, asc, ne, inArray, sql } from 'drizzle-orm';
import { zValidator } from '@hono/zod-validator';
import {
  BIO_RESERVED_SLUGS,
  BIO_SLUG_REGEX,
  BIO_SOCIAL_PLATFORMS,
  BIO_THEME_PRESETS,
  PLAN_POLICIES,
  buildBioSocialIconSvg,
  buildPublicBioUrl,
  normalizeBioSlug,
  normalizeBioSocialUrl,
  resolveBioRenderTokens,
  updateBioSchema,
  type BioSocialItem,
  type BioSocialPlatform,
  type BioTheme,
  type BioThemePresetId,
} from '@sprintdm/shared';
import type { Context } from 'hono';
import type { AppConfig, HonoVariables } from '../adapters/types.js';
import {
  users,
  igAccounts,
  linkInBioPages,
  linkInBioLinks,
  dailyAnalytics,
} from '../db/schema.js';
import { isUniqueConstraintError, safeJsonParse } from '../lib/db-errors.js';
import { getClientIp, hashIp } from '../lib/rate-limit.js';
import { requireAuth } from '../lib/session.js';

const BOT_UA_PATTERN =
  /bot|crawler|spider|slurp|facebookexternalhit|whatsapp|telegrambot|twitterbot|linkedinbot|discordbot|slackbot|preview|curl|wget|python-requests|headless/i;

export const bioApiRoutes = new Hono<{ Variables: HonoVariables }>();
export const bioPublicRoutes = new Hono<{ Variables: HonoVariables }>();
export const bioAtRoutes = new Hono<{ Variables: HonoVariables }>();
export const bioSitemapRoutes = new Hono<{ Variables: HonoVariables }>();

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeHref(url: string): string {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' ||
      u.protocol === 'http:' ||
      u.protocol === 'mailto:'
      ? u.toString()
      : '#';
  } catch {
    return '#';
  }
}

function parseBioSocials(raw: string, logContext: string): BioSocialItem[] {
  const parsed = safeJsonParse<unknown[]>(raw, [], logContext);
  if (!Array.isArray(parsed)) return [];
  const valid: BioSocialItem[] = [];
  for (const entry of parsed) {
    if (!entry || typeof entry !== 'object') continue;
    const candidate = entry as {
      id?: unknown;
      platform?: unknown;
      url?: unknown;
      isActive?: unknown;
    };
    if (
      typeof candidate.platform !== 'string' ||
      !(candidate.platform in BIO_SOCIAL_PLATFORMS) ||
      typeof candidate.url !== 'string'
    ) {
      continue;
    }
    const platform = candidate.platform as BioSocialPlatform;
    const normalizedUrl = normalizeBioSocialUrl(platform, candidate.url);
    if (!normalizedUrl) continue;
    valid.push({
      ...(typeof candidate.id === 'string' ? { id: candidate.id } : {}),
      platform,
      url: normalizedUrl,
      isActive: candidate.isActive !== false,
    });
  }
  return valid;
}

bioApiRoutes.use('*', requireAuth);

bioApiRoutes.get('/check-slug', async (c) => {
  const userId = c.get('userId')!;
  const rawSlug = c.req.query('slug') ?? '';
  const igAccountId = c.req.query('igAccountId') ?? '';
  const normalizedSlug = normalizeBioSlug(rawSlug);
  const db = c.get('db');

  if (!BIO_SLUG_REGEX.test(normalizedSlug)) {
    return c.json({
      available: false,
      normalizedSlug,
      reason: 'invalid' as const,
      suggestions: [] as string[],
    });
  }

  if (BIO_RESERVED_SLUGS.has(normalizedSlug)) {
    return c.json({
      available: false,
      normalizedSlug,
      reason: 'reserved' as const,
      suggestions: [] as string[],
    });
  }

  let verifiedAccountId = '';
  if (igAccountId) {
    const [acct] = await db
      .select({ id: igAccounts.id })
      .from(igAccounts)
      .where(
        and(eq(igAccounts.id, igAccountId), eq(igAccounts.userId, userId)),
      )
      .limit(1);
    if (acct) verifiedAccountId = acct.id;
  }

  const [existing] = await db
    .select({ igAccountId: linkInBioPages.igAccountId })
    .from(linkInBioPages)
    .where(eq(linkInBioPages.slug, normalizedSlug))
    .limit(1);

  if (!existing) {
    return c.json({
      available: true,
      normalizedSlug,
      reason: 'available' as const,
      suggestions: [] as string[],
    });
  }

  if (verifiedAccountId && existing.igAccountId === verifiedAccountId) {
    return c.json({
      available: true,
      normalizedSlug,
      reason: 'owned' as const,
      suggestions: [] as string[],
    });
  }

  const candidates = [
    `${normalizedSlug.slice(0, 31)}_official`,
    `${normalizedSlug.slice(0, 37)}_hq`,
    `${normalizedSlug.slice(0, 36)}.bio`,
  ].filter(
    (s) =>
      s !== normalizedSlug &&
      BIO_SLUG_REGEX.test(s) &&
      !BIO_RESERVED_SLUGS.has(s),
  );

  let suggestions: string[] = [];
  if (candidates.length > 0) {
    const takenRows = await db
      .select({ slug: linkInBioPages.slug })
      .from(linkInBioPages)
      .where(inArray(linkInBioPages.slug, candidates));
    const takenSet = new Set(takenRows.map((r) => r.slug));
    suggestions = candidates.filter((s) => !takenSet.has(s));
  }

  return c.json({
    available: false,
    normalizedSlug,
    reason: 'taken' as const,
    suggestions,
  });
});

bioApiRoutes.get('/', async (c) => {
  const userId = c.get('userId')!;
  const igAccountId = c.req.query('igAccountId');
  if (!igAccountId) {
    return c.json({ error: 'igAccountId query param required' }, 400);
  }
  const db = c.get('db');

  const [page] = await db
    .select()
    .from(linkInBioPages)
    .where(
      and(
        eq(linkInBioPages.userId, userId),
        eq(linkInBioPages.igAccountId, igAccountId),
      ),
    )
    .limit(1);

  if (!page) return c.json({ page: null, links: [] });

  const links = await db
    .select()
    .from(linkInBioLinks)
    .where(eq(linkInBioLinks.pageId, page.id))
    .orderBy(asc(linkInBioLinks.sortOrder));

  return c.json({
    page: {
      ...page,
      theme: safeJsonParse<BioTheme>(
        page.themeJson,
        {
          preset: 'ink',
          bgColor: BIO_THEME_PRESETS.ink.bgColor,
          cardColor: BIO_THEME_PRESETS.ink.cardColor,
          accentColor: BIO_THEME_PRESETS.ink.accentColor,
          textColor: BIO_THEME_PRESETS.ink.textColor,
        },
        `bio:${page.id}.theme`,
      ),
      socials: parseBioSocials(page.socialsJson, `bio:${page.id}.socials`),
    },
    links: links.map((l) => ({ ...l, isActive: l.isActive === 1 })),
  });
});

bioApiRoutes.put('/', zValidator('json', updateBioSchema), async (c) => {
  const userId = c.get('userId')!;
  const input = c.req.valid('json');
  const db = c.get('db');

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!user) return c.json({ error: 'User not found' }, 404);

  const [acct] = await db
    .select()
    .from(igAccounts)
    .where(
      and(
        eq(igAccounts.id, input.igAccountId),
        eq(igAccounts.userId, userId),
      ),
    )
    .limit(1);
  if (!acct) return c.json({ error: 'Instagram account not found' }, 404);

  const allowCustomTheme = PLAN_POLICIES[user.plan].allowCustomBioTheme;
  const presetId: BioThemePresetId =
    input.theme.preset in BIO_THEME_PRESETS ? input.theme.preset : 'ink';
  const preset = BIO_THEME_PRESETS[presetId];
  // Every plan may pick a preset theme. Custom colours (accent included)
  // stay a Creator Unlimited feature: free pages store the preset palette.
  const effectiveTheme = allowCustomTheme
    ? input.theme
    : {
        preset: presetId,
        bgColor: preset.bgColor,
        cardColor: preset.cardColor,
        accentColor: preset.accentColor,
        textColor: preset.textColor,
      };

  const [slugOwner] = await db
    .select({ id: linkInBioPages.id })
    .from(linkInBioPages)
    .where(
      and(
        eq(linkInBioPages.slug, input.slug),
        ne(linkInBioPages.igAccountId, input.igAccountId),
      ),
    )
    .limit(1);
  if (slugOwner) {
    return c.json(
      { error: 'This handle slug is already taken. Choose another.' },
      409,
    );
  }

  const normalizedSocials = input.socials.map((s) => ({
    id: s.id || crypto.randomUUID(),
    platform: s.platform,
    url: normalizeBioSocialUrl(s.platform, s.url) ?? s.url,
    isActive: s.isActive,
  }));

  const now = Date.now();
  const [existingPage] = await db
    .select()
    .from(linkInBioPages)
    .where(eq(linkInBioPages.igAccountId, input.igAccountId))
    .limit(1);

  const pageId = existingPage ? existingPage.id : crypto.randomUUID();

  // Preserve accumulated click counts ONLY for link IDs that already belong to
  // this exact pageId (never trust arbitrary client-supplied global primary keys,
  // and deduplicate IDs so a duplicate cannot fail after delete).
  const existingLinks = existingPage
    ? await db
        .select({ id: linkInBioLinks.id, clicks: linkInBioLinks.clicks })
        .from(linkInBioLinks)
        .where(eq(linkInBioLinks.pageId, pageId))
    : [];
  const clicksById = new Map(existingLinks.map((l) => [l.id, l.clicks]));
  const assignedIds = new Set<string>();

  const rowsToInsert = input.links.map((l, idx) => {
    const canReuseId = Boolean(
      l.id && clicksById.has(l.id) && !assignedIds.has(l.id),
    );
    const resolvedId = canReuseId ? l.id! : crypto.randomUUID();
    assignedIds.add(resolvedId);
    return {
      id: resolvedId,
      pageId,
      title: l.title,
      url: l.url,
      sortOrder: idx,
      clicks: canReuseId ? (clicksById.get(resolvedId) ?? 0) : 0,
      isActive: l.isActive ? 1 : 0,
    };
  });

  const isIndexable =
    rowsToInsert.some((r) => r.isActive === 1) ||
    input.bioText.trim().length > 0 ||
    normalizedSocials.some((s) => s.isActive)
      ? 1
      : 0;

  // Update page row + delete old links + insert each link row inside ONE atomic
  // transaction. Inserting row-by-row stays at 7 bound params per statement
  // (well below Cloudflare D1's 100-bind-parameter limit even at 20 links).
  try {
    if (typeof (db as { batch?: unknown }).batch === 'function') {
      const pageStmt = existingPage
        ? db
            .update(linkInBioPages)
            .set({
              slug: input.slug,
              displayName: input.displayName,
              bioText: input.bioText,
              avatarUrl: acct.profilePicUrl ?? existingPage.avatarUrl ?? null,
              themeJson: JSON.stringify(effectiveTheme),
              socialsJson: JSON.stringify(normalizedSocials),
              isIndexable,
              updatedAt: now,
            })
            .where(eq(linkInBioPages.id, pageId))
        : db.insert(linkInBioPages).values({
            id: pageId,
            userId,
            igAccountId: input.igAccountId,
            slug: input.slug,
            displayName: input.displayName,
            bioText: input.bioText,
            avatarUrl: acct.profilePicUrl ?? null,
            themeJson: JSON.stringify(effectiveTheme),
            socialsJson: JSON.stringify(normalizedSocials),
            totalViews: 0,
            isIndexable,
            updatedAt: now,
          });
      const deleteStmt = db
        .delete(linkInBioLinks)
        .where(eq(linkInBioLinks.pageId, pageId));
      const insertStmts = rowsToInsert.map((row) =>
        db.insert(linkInBioLinks).values(row),
      );
      await db.batch([pageStmt, deleteStmt, ...insertStmts]);
    } else {
      (
        db as unknown as {
          transaction: <T>(fn: (tx: typeof db) => T) => T;
        }
      ).transaction((tx) => {
        if (existingPage) {
          tx.update(linkInBioPages)
            .set({
              slug: input.slug,
              displayName: input.displayName,
              bioText: input.bioText,
              avatarUrl: acct.profilePicUrl ?? existingPage.avatarUrl ?? null,
              themeJson: JSON.stringify(effectiveTheme),
              socialsJson: JSON.stringify(normalizedSocials),
              isIndexable,
              updatedAt: now,
            })
            .where(eq(linkInBioPages.id, pageId))
            .run();
        } else {
          tx.insert(linkInBioPages)
            .values({
              id: pageId,
              userId,
              igAccountId: input.igAccountId,
              slug: input.slug,
              displayName: input.displayName,
              bioText: input.bioText,
              avatarUrl: acct.profilePicUrl ?? null,
              themeJson: JSON.stringify(effectiveTheme),
              socialsJson: JSON.stringify(normalizedSocials),
              totalViews: 0,
              isIndexable,
              updatedAt: now,
            })
            .run();
        }
        tx.delete(linkInBioLinks)
          .where(eq(linkInBioLinks.pageId, pageId))
          .run();
        for (const row of rowsToInsert) {
          tx.insert(linkInBioLinks).values(row).run();
        }
      });
    }
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      return c.json(
        { error: 'This handle slug is already taken. Choose another.' },
        409,
      );
    }
    throw err;
  }

  return c.json({ ok: true, slug: input.slug });
});

const SPEED_BADGE_SVG = `<svg width="24" height="16" viewBox="0 0 54 36" fill="none" aria-hidden="true"><defs><linearGradient id="bio-speed-grad" x1="2" y1="30" x2="50" y2="6" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#2625FF" /><stop offset="55%" stop-color="#5C1FFF" /><stop offset="100%" stop-color="#8924FF" /></linearGradient></defs><path d="M18 6 H34 C43.4 6 50 11.2 50 18 C50 24.8 43.4 30 34 30 H12.5 C11.1 30 10 28.9 10 27.5 C10 26.1 11.1 25 12.5 25 H33.5 C39.8 25 44.2 22 44.2 18 C44.2 14 39.8 11 33.5 11 H18 C16.6 11 15.5 9.9 15.5 8.5 C15.5 7.1 16.6 6 18 6 Z" fill="url(#bio-speed-grad)" /><rect x="2" y="15.5" width="27" height="5" rx="2.5" fill="url(#bio-speed-grad)" /><rect x="8" y="25" width="12" height="5" rx="2.5" fill="url(#bio-speed-grad)" /></svg>`;

const LINK_ARROW_SVG = `<svg class="arrow" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17L17 7M9 7h8v8" /></svg>`;

function buildBrandFooterHtml(siteUrl: string): string {
  const cleanSiteUrl = siteUrl.replace(/\/$/, '');
  return `<footer class="brand-footer"><a class="brand-pill" href="${escapeHtml(cleanSiteUrl)}" target="_blank" rel="noopener noreferrer">${SPEED_BADGE_SVG}<span>Powered by SprintDM</span><span class="brand-sep" aria-hidden="true"></span><span class="brand-domain">sprintdm.site</span></a></footer>`;
}

function safeJsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}

function bioShell(opts: {
  title: string;
  description?: string;
  canonicalUrl?: string;
  robots: 'index, follow' | 'noindex, nofollow';
  faviconUrl: string;
  ogType: 'profile' | 'website';
  ogUrl: string;
  ogImage: string;
  twitterCard: 'summary' | 'summary_large_image';
  jsonLd?: Record<string, unknown>;
  bg: string;
  card: string;
  accent: string;
  text: string;
  buttonText: string;
  footerBg: string;
  footerText: string;
  radius: number;
  avatarRadius: string;
  socialRadius: string;
  headingFont: string;
  bodyFont: string;
  scheme: 'dark' | 'light';
  layoutStyle: string;
  accentText: string;
  mainHtml: string;
  footerHtml: string;
}): string {
  const metaDescription = opts.description ?? `${opts.title} — Creator links on SprintDM.`;
  const canonicalTag = opts.canonicalUrl
    ? `<link rel="canonical" href="${escapeHtml(opts.canonicalUrl)}" />`
    : '';
  const jsonLdTag = opts.jsonLd
    ? `<script type="application/ld+json">${safeJsonLd(opts.jsonLd)}</script>`
    : '';
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta name="theme-color" content="${opts.bg}" />
  <meta name="color-scheme" content="${opts.scheme}" />
  <meta name="robots" content="${opts.robots}" />
  <title>${escapeHtml(opts.title)}</title>
  <meta name="description" content="${escapeHtml(metaDescription)}" />
  ${canonicalTag}
  <link rel="icon" type="image/svg+xml" href="${escapeHtml(opts.faviconUrl)}" />
  <meta property="og:type" content="${opts.ogType}" />
  <meta property="og:site_name" content="SprintDM" />
  <meta property="og:title" content="${escapeHtml(opts.title)}" />
  <meta property="og:description" content="${escapeHtml(metaDescription)}" />
  <meta property="og:url" content="${escapeHtml(opts.ogUrl)}" />
  <meta property="og:image" content="${escapeHtml(opts.ogImage)}" />
  <meta name="twitter:card" content="${opts.twitterCard}" />
  <meta name="twitter:title" content="${escapeHtml(opts.title)}" />
  <meta name="twitter:description" content="${escapeHtml(metaDescription)}" />
  <meta name="twitter:image" content="${escapeHtml(opts.ogImage)}" />
  ${jsonLdTag}
  <style>
    *{box-sizing:border-box}
    body{margin:0;min-height:100vh;background:${opts.bg};color:${opts.text};font-family:${opts.bodyFont};display:flex;flex-direction:column;align-items:center;padding:48px 16px 32px}
    body[data-layout="portrait"],body[data-layout="vinyl"]{padding-top:0}
    body[data-layout="signature"]{background-image:radial-gradient(rgba(42,36,32,0.055) 1px,transparent 0);background-size:8px 8px}
    body[data-layout="window"]{background-image:linear-gradient(180deg,#91A8C3 0%,#C6D3E1 46%,#839AB4 100%)}
    body[data-layout="zine"]{background-image:repeating-linear-gradient(0deg,rgba(20,20,20,0.03) 0px,rgba(20,20,20,0.03) 1px,transparent 1px,transparent 4px)}
    .wrap{width:100%;max-width:480px;flex:1 0 auto;text-align:center}
    .avatar,.avatar-fallback{width:96px;height:96px;border-radius:${opts.avatarRadius};border:3px solid ${opts.accent};outline:1px solid color-mix(in srgb, ${opts.accent} 40%, transparent);outline-offset:4px;margin:0 auto 18px;background:${opts.card}}
    .avatar{object-fit:cover;display:block}
    .avatar-fallback{display:flex;align-items:center;justify-content:center;color:${opts.buttonText};font-family:${opts.headingFont};font-size:1.65rem;font-weight:600}
    h1{font-family:${opts.headingFont};font-size:1.5rem;font-weight:600;letter-spacing:-0.01em;margin:0 0 8px;overflow-wrap:break-word}
    .bio{opacity:.78;margin:0 0 24px;font-size:.98rem;line-height:1.55;overflow-wrap:break-word}
    .socials{display:flex;flex-wrap:wrap;justify-content:center;gap:10px;margin:0 0 24px}
    .socials-bottom{margin:20px 0 0}
    .social-btn{width:42px;height:42px;border-radius:${opts.socialRadius};background:${opts.footerBg};color:${opts.footerText};border:1px solid color-mix(in srgb, ${opts.text} 14%, transparent);display:inline-flex;align-items:center;justify-content:center;text-decoration:none;transition:transform .12s ease,border-color .12s ease}
    .social-btn svg{display:block}
    .social-btn:hover{transform:translateY(-1px);border-color:${opts.accent}}
    .social-btn:focus-visible{outline:3px solid ${opts.accent};outline-offset:3px}
    .btn{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:56px;width:100%;padding:16px 20px;margin-bottom:12px;border-radius:${opts.radius}px;background:${opts.card};color:${opts.buttonText};text-decoration:none;font-weight:600;font-size:1rem;text-align:left;border:1px solid color-mix(in srgb, ${opts.text} 12%, transparent);transition:transform .12s ease,border-color .12s ease}
    .btn .arrow{flex:0 0 auto;opacity:.78}
    .btn:hover{transform:translateY(-1px);border-color:${opts.accent}}
    .btn:focus-visible{outline:3px solid ${opts.accent};outline-offset:3px}
    .empty{border:1px dashed color-mix(in srgb, ${opts.text} 28%, transparent);border-radius:${opts.radius}px;padding:20px;opacity:.75;font-size:.95rem;margin:0 0 12px}
    .portrait-hero{position:relative;min-height:244px;border-radius:0 0 24px 24px;overflow:hidden;background:linear-gradient(155deg,#4B382D 0%,#1E1612 100%);padding:24px 20px 20px;display:flex;flex-direction:column;justify-content:space-between;text-align:left;margin-bottom:20px}
    .portrait-hero img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
    .portrait-scrim{position:absolute;inset:0;background:linear-gradient(180deg,rgba(20,16,13,.52) 0%,rgba(20,16,13,.18) 46%,rgba(20,16,13,.72) 100%)}
    .portrait-layer{position:relative;z-index:1}
    .portrait-first{font-family:${opts.headingFont};font-size:2.15rem;font-weight:600;line-height:.98;letter-spacing:-0.02em;color:#FFFFFF;margin:0;overflow-wrap:break-word}
    .portrait-arrow{display:inline-flex;margin-top:8px;color:#FFFFFF}
    .portrait-bio{max-width:65%;font-size:.88rem;line-height:1.4;color:#F5EFEA;margin:6px 0 0;overflow-wrap:break-word}
    .portrait-bottom{position:relative;z-index:1;display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin-top:16px}
    .portrait-handle{padding:5px 11px;border-radius:999px;background:rgba(255,255,255,.92);color:#2A211C;font-size:.78rem;font-weight:600}
    .portrait-rest{font-family:${opts.headingFont};font-size:1.75rem;font-weight:600;line-height:1;color:#FFFFFF;text-align:right;overflow-wrap:break-word}
    .btn-center{justify-content:center;text-align:center}
    .btn-lead{background:${opts.accent};color:${opts.accentText};border-color:${opts.accent}}
    .btn-portrait-outline{background:${opts.card};color:${opts.text};border:1.5px solid ${opts.accent}}
    body[data-layout="signature"] .avatar,body[data-layout="signature"] .avatar-fallback{width:88px;height:88px;border:1.5px solid ${opts.accent};outline:none}
    body[data-layout="signature"] h1{font-style:italic;font-weight:400;font-size:1.95rem}
    body[data-layout="signature"] .bio{font-size:.78rem;letter-spacing:.14em;text-transform:uppercase}
    body[data-layout="signature"] .btn{justify-content:center;text-align:center;border:1px solid color-mix(in srgb,${opts.text} 55%,transparent);font-size:.9rem;letter-spacing:.06em;text-transform:uppercase;font-weight:500}
    body[data-layout="signature"] .social-btn{border-color:color-mix(in srgb,${opts.text} 35%,transparent)}
    .vinyl-banner{height:112px;position:relative;overflow:hidden;background:linear-gradient(135deg,${opts.accent} 0%,#2B1B10 62%,#140E0A 100%)}
    .vinyl-banner img{width:100%;height:100%;object-fit:cover;opacity:.35;filter:blur(4px);transform:scale(1.1)}
    .vinyl-inner{padding:0 4px}
    body[data-layout="vinyl"] .avatar,body[data-layout="vinyl"] .avatar-fallback{position:relative;width:88px;height:88px;border:4px solid ${opts.bg};outline:none;margin:-44px auto 12px}
    .btn-vinyl{border-radius:999px;padding:8px 16px 8px 8px;border-color:rgba(255,255,255,.08)}
    .vinyl-badge{width:34px;height:34px;border-radius:999px;background:${opts.accent};color:${opts.accentText};display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto}
    .vinyl-title{flex:1;min-width:0;text-align:center;overflow-wrap:break-word}
    .vinyl-num{font-variant-numeric:tabular-nums;font-size:.95rem;opacity:.82;flex:0 0 auto}
    .os-window{background:#DEDAD4;border:1.5px solid #14161A;box-shadow:4px 4px 0 #14161A;border-radius:2px;overflow:hidden;text-align:left;margin-bottom:16px}
    .os-bar{background:${opts.accent};color:${opts.accentText};border-bottom:1.5px solid #14161A;padding:6px 10px;display:flex;align-items:center;justify-content:space-between;font-size:.78rem;font-weight:700}
    .os-close{width:16px;height:16px;background:#DEDAD4;color:#14161A;border:1px solid #14161A;display:inline-flex;align-items:center;justify-content:center;font-size:11px;line-height:1}
    .os-body{padding:14px;display:flex;align-items:center;gap:14px}
    .os-avatar,.os-avatar-fallback{width:68px;height:68px;border-radius:4px;border:1.5px solid #14161A;flex:0 0 auto;background:#FFFFFF}
    .os-avatar{object-fit:cover;display:block}
    .os-avatar-fallback{display:flex;align-items:center;justify-content:center;font-family:${opts.headingFont};font-size:1.25rem;font-weight:700;color:#14161A}
    body[data-layout="window"] h1{font-size:1.25rem;font-weight:700;margin:0 0 4px;color:#14161A}
    .os-handle{font-size:.8rem;color:#2E3238}
    body[data-layout="window"] .bio{color:#14161A;opacity:.92;font-weight:500}
    body[data-layout="window"] .btn{justify-content:center;text-align:center;background:rgba(255,255,255,.84);color:#14161A;border:1.5px solid #14161A;box-shadow:2px 2px 0 #14161A;font-weight:500}
    body[data-layout="window"] .social-btn,body[data-layout="window"] .brand-pill{border:1.5px solid #14161A}
    .lilac-frame{background:${opts.card};border-radius:20px;padding:22px 20px 54px}
    .lilac-handle{font-size:.78rem;color:${opts.text};opacity:.72;margin-bottom:6px}
    body[data-layout="lilac"] .lilac-frame h1{font-size:1.85rem;line-height:1.05;margin:0}
    body[data-layout="lilac"] .avatar,body[data-layout="lilac"] .avatar-fallback{width:84px;height:84px;border:4px solid ${opts.bg};outline:2px solid ${opts.card};outline-offset:0;margin:-42px auto 12px}
    .zine-card{width:156px;margin:0 auto 14px;background:${opts.accent};border:2px solid #141414;box-shadow:4px 4px 0 #141414;border-radius:4px;padding:8px}
    .zine-photo,.zine-photo-fallback{width:100%;height:112px;border-radius:2px;border:1.5px solid #141414;display:block}
    .zine-photo{object-fit:cover}
    .zine-photo-fallback{display:flex;align-items:center;justify-content:center;background:${opts.card};color:${opts.buttonText};font-size:1.6rem;font-weight:800}
    .zine-scrub{margin-top:7px;display:flex;align-items:center;gap:6px;font-size:.72rem;font-weight:700;color:${opts.accentText}}
    .zine-line{flex:1;height:2px;background:currentColor;opacity:.72}
    body[data-layout="zine"] h1{color:${opts.card};font-size:1.8rem;font-weight:800;letter-spacing:-0.02em}
    body[data-layout="zine"] .bio{color:#141414;opacity:1;font-weight:600;margin-bottom:16px}
    .zine-stage{background:${opts.accent};border:2px solid #141414;box-shadow:5px 5px 0 #141414;border-radius:4px;padding:16px 14px}
    body[data-layout="zine"] .btn{justify-content:center;text-align:center;border:1.5px solid #141414;box-shadow:3px 3px 0 #141414;font-weight:700}
    body[data-layout="zine"] .social-btn{background:transparent;color:#141414;border:1.5px solid #141414}
    body[data-layout="zine"] .brand-pill{border:1.5px solid #141414}
    .brand-footer{width:100%;max-width:480px;margin-top:36px;display:flex;justify-content:center}
    .brand-pill{display:inline-flex;align-items:center;gap:8px;padding:8px 14px;border-radius:${opts.socialRadius};background:${opts.footerBg};color:${opts.footerText};border:1px solid color-mix(in srgb, ${opts.text} 14%, transparent);text-decoration:none;font-size:.78rem;font-weight:500;transition:transform .12s ease,border-color .12s ease}
    .brand-pill:hover{transform:translateY(-1px);border-color:${opts.accent}}
    .brand-pill:focus-visible{outline:3px solid ${opts.accent};outline-offset:3px}
    .brand-sep{width:1px;height:12px;background:currentColor;opacity:.24}
    .brand-domain{font-weight:600;opacity:.82}
    @media (prefers-reduced-motion: reduce){
      .btn,.social-btn,.brand-pill{transition:none}
      .btn:hover,.social-btn:hover,.brand-pill:hover{transform:none}
    }
  </style>
</head>
<body data-layout="${escapeHtml(opts.layoutStyle)}">
  <main class="wrap">
    ${opts.mainHtml}
  </main>
  ${opts.footerHtml}
</body>
</html>`;
}

type BioContext = Context<{ Variables: HonoVariables }>;

function getHostWithPort(urlStr: string): string {
  try {
    return new URL(urlStr).host.toLowerCase();
  } catch {
    return '';
  }
}

function isDirectApiHostRequest(c: BioContext, config: AppConfig): boolean {
  const hostHeader = (c.req.header('host') ?? '').toLowerCase();
  const apiHost = getHostWithPort(config.apiUrl);
  const siteHost = getHostWithPort(config.siteUrl);
  return Boolean(hostHeader) && hostHeader === apiHost && apiHost !== siteHost;
}

function shouldRedirectLegacyBio(c: BioContext, config: AppConfig): boolean {
  if (isDirectApiHostRequest(c, config)) return false;
  const siteBase = config.siteUrl.replace(/\/$/, '');
  if (siteBase.startsWith('https://')) return true;
  const hostHeader = (c.req.header('host') ?? '').toLowerCase();
  return Boolean(hostHeader) && hostHeader === getHostWithPort(config.siteUrl);
}

async function renderBioPageBySlug(c: BioContext, rawSlugParam: string) {
  const rawSlug = rawSlugParam.replace(/^@+/, '').toLowerCase();
  const db = c.get('db');
  const config = c.get('config');
  const siteBase = config.siteUrl.replace(/\/$/, '');
  const appBase = config.appUrl.replace(/\/$/, '');
  const directApi = isDirectApiHostRequest(c, config);
  const assetBase = directApi ? appBase : siteBase;

  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  c.header('Cache-Control', 'public, max-age=0, must-revalidate');

  const [page] = rawSlug
    ? await db
        .select()
        .from(linkInBioPages)
        .where(eq(linkInBioPages.slug, rawSlug))
        .limit(1)
    : [];

  if (!page) {
    const tokens = resolveBioRenderTokens({ preset: 'ink' });
    c.header('X-Robots-Tag', 'noindex, nofollow');
    return c.html(
      bioShell({
        title: 'Creator page not found | SprintDm',
        description: 'This SprintDM creator page could not be found.',
        robots: 'noindex, nofollow',
        faviconUrl: `${assetBase}/icon.svg`,
        ogType: 'website',
        ogUrl: `${siteBase}/@${encodeURIComponent(rawSlug || 'creator')}`,
        ogImage: `${assetBase}/og-image.png`,
        twitterCard: 'summary',
        bg: tokens.bg,
        card: tokens.card,
        accent: tokens.accent,
        text: tokens.text,
        buttonText: tokens.buttonText,
        footerBg: tokens.footerBg,
        footerText: tokens.footerText,
        radius: tokens.radius,
        avatarRadius: tokens.avatarRadius,
        socialRadius: tokens.socialRadius,
        headingFont: tokens.headingFont,
        bodyFont: tokens.bodyFont,
        scheme: tokens.colorScheme,
        layoutStyle: tokens.layoutStyle,
        accentText: tokens.accentText,
        mainHtml:
          '<h1>Creator page not found</h1><p class="bio">Check the link and try again.</p>',
        footerHtml: buildBrandFooterHtml(siteBase),
      }),
      404,
    );
  }

  const ua = c.req.header('user-agent') ?? '';
  const isLikelyBot = c.req.method === 'HEAD' || (ua.length > 0 && BOT_UA_PATTERN.test(ua));
  if (!isLikelyBot) {
    const adapters = c.get('adapters');
    const ipHash = await hashIp(getClientIp(c));
    const dayKey = new Date().toISOString().slice(0, 10);
    const viewKey = `bio_view:${page.id}:${ipHash}:${dayKey}`;
    const seen = await adapters.cacheGet<number>(viewKey);
    if (!seen) {
      await db
        .update(linkInBioPages)
        .set({ totalViews: sql`${linkInBioPages.totalViews} + 1` })
        .where(eq(linkInBioPages.id, page.id));
      await adapters.cacheSet(viewKey, 1, 86_400);
    }
  }

  const links = await db
    .select()
    .from(linkInBioLinks)
    .where(
      and(eq(linkInBioLinks.pageId, page.id), eq(linkInBioLinks.isActive, 1)),
    )
    .orderBy(asc(linkInBioLinks.sortOrder));

  const theme = safeJsonParse<BioTheme>(
    page.themeJson,
    {
      preset: 'ink',
      bgColor: BIO_THEME_PRESETS.ink.bgColor,
      cardColor: BIO_THEME_PRESETS.ink.cardColor,
      accentColor: BIO_THEME_PRESETS.ink.accentColor,
      textColor: BIO_THEME_PRESETS.ink.textColor,
    },
    `bio:${page.id}.theme`,
  );
  const tokens = resolveBioRenderTokens(theme);
  const socials = parseBioSocials(
    page.socialsJson,
    `bio:${page.id}.socials`,
  ).filter((s) => s.isActive);
  const canonicalUrl = buildPublicBioUrl(rawSlug, siteBase);
  const apiBase = config.apiUrl.replace(/\/$/, '');
  const clickOrigin = directApi
    ? `${apiBase}/@${encodeURIComponent(rawSlug)}`
    : shouldRedirectLegacyBio(c, config)
      ? `${siteBase}/@${encodeURIComponent(rawSlug)}`
      : `${apiBase}/u/${encodeURIComponent(rawSlug)}`;

  const layout = tokens.layoutStyle;
  const socialsHtml = socials.length
    ? `<nav class="socials${layout === 'portrait' || layout === 'signature' || layout === 'window' || layout === 'zine' ? ' socials-bottom' : ''}" aria-label="Social links">${socials
        .map((s) => {
          const href = safeHref(s.url);
          const relAttrs =
            s.platform === 'email' ? '' : ' target="_blank" rel="noopener noreferrer"';
          return `<a class="social-btn" href="${escapeHtml(href)}" aria-label="${escapeHtml(BIO_SOCIAL_PLATFORMS[s.platform].label)}"${relAttrs}>${buildBioSocialIconSvg(s.platform, 18)}</a>`;
        })
        .join('')}</nav>`
    : '';

  const linkButtonsHtml = links.length
    ? links
        .map((l, idx) => {
          const clickHref = escapeHtml(
            `${clickOrigin}/click/${encodeURIComponent(l.id)}`,
          );
          const safeTitle = escapeHtml(l.title);
          if (layout === 'vinyl') {
            return `<a class="btn btn-vinyl" href="${clickHref}"><span class="vinyl-badge" aria-hidden="true">${LINK_ARROW_SVG}</span><span class="vinyl-title">${safeTitle}</span><span class="vinyl-num">${String(idx + 1).padStart(2, '0')}</span></a>`;
          }
          if (layout === 'portrait') {
            return `<a class="btn btn-center ${idx === 0 ? 'btn-lead' : 'btn-portrait-outline'}" href="${clickHref}"><span>${safeTitle}</span></a>`;
          }
          if (layout === 'lilac') {
            return `<a class="btn btn-center ${idx === 0 ? 'btn-lead' : ''}" href="${clickHref}"><span>${safeTitle}</span></a>`;
          }
          if (
            layout === 'signature' ||
            layout === 'window' ||
            layout === 'zine'
          ) {
            return `<a class="btn btn-center" href="${clickHref}"><span>${safeTitle}</span></a>`;
          }
          return `<a class="btn" href="${clickHref}"><span>${safeTitle}</span>${LINK_ARROW_SVG}</a>`;
        })
        .join('\n')
    : '<p class="empty">No links yet.</p>';

  const footerHtml = buildBrandFooterHtml(siteBase);

  const initials =
    page.displayName.replace(/^@/, '').slice(0, 2).toUpperCase() || 'SD';
  const safeAvatarUrl = page.avatarUrl ? safeHref(page.avatarUrl) : '#';
  const hasAvatar = safeAvatarUrl !== '#';
  const avatarHtml = hasAvatar
    ? `<img class="avatar" src="${escapeHtml(safeAvatarUrl)}" alt="${escapeHtml(page.displayName)}" />`
    : `<div class="avatar-fallback" aria-hidden="true">${escapeHtml(initials)}</div>`;
  const bioHtml = page.bioText
    ? `<p class="bio">${escapeHtml(page.bioText)}</p>`
    : '';
  const downRightArrowSvg = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 7l10 10M17 7v10H7" /></svg>`;

  const mainHtml = (() => {
    if (layout === 'portrait') {
      const words = page.displayName.trim().split(/\s+/).filter(Boolean);
      const firstWord = words[0] ?? page.displayName;
      const restWords = words.slice(1).join(' ');
      const heroImg = hasAvatar
        ? `<img src="${escapeHtml(safeAvatarUrl)}" alt="${escapeHtml(page.displayName)}" />`
        : '';
      const heroBio = page.bioText.trim() || `@${rawSlug}`;
      return `<header class="portrait-hero">${heroImg}<div class="portrait-scrim" aria-hidden="true"></div><div class="portrait-layer"><h1 class="portrait-first">${escapeHtml(firstWord)}</h1><span class="portrait-arrow">${downRightArrowSvg}</span><p class="portrait-bio">${escapeHtml(heroBio)}</p></div><div class="portrait-bottom"><span class="portrait-handle">@${escapeHtml(rawSlug)}</span>${restWords ? `<span class="portrait-rest">${escapeHtml(restWords)}</span>` : ''}</div></header><section>${linkButtonsHtml}</section>${socialsHtml}`;
    }

    if (layout === 'vinyl') {
      const bannerImg = hasAvatar
        ? `<img src="${escapeHtml(safeAvatarUrl)}" alt="" aria-hidden="true" />`
        : '';
      return `<div class="vinyl-banner">${bannerImg}</div><div class="vinyl-inner">${avatarHtml}<h1>${escapeHtml(page.displayName)}</h1>${bioHtml}${socialsHtml}<section>${linkButtonsHtml}</section></div>`;
    }

    if (layout === 'window') {
      const osAvatar = hasAvatar
        ? `<img class="os-avatar" src="${escapeHtml(safeAvatarUrl)}" alt="${escapeHtml(page.displayName)}" />`
        : `<div class="os-avatar-fallback" aria-hidden="true">${escapeHtml(initials)}</div>`;
      return `<header class="os-window"><div class="os-bar"><span>@${escapeHtml(rawSlug)}</span><span class="os-close" aria-hidden="true">×</span></div><div class="os-body">${osAvatar}<div><h1>${escapeHtml(page.displayName)}</h1><div class="os-handle">@${escapeHtml(rawSlug)}</div></div></div></header>${bioHtml}<section>${linkButtonsHtml}</section>${socialsHtml}`;
    }

    if (layout === 'lilac') {
      return `<div class="lilac-frame"><div class="lilac-handle">@${escapeHtml(rawSlug)}</div><h1>${escapeHtml(page.displayName)}</h1></div>${avatarHtml}${bioHtml}${socialsHtml}<section>${linkButtonsHtml}</section>`;
    }

    if (layout === 'zine') {
      const zinePhoto = hasAvatar
        ? `<img class="zine-photo" src="${escapeHtml(safeAvatarUrl)}" alt="${escapeHtml(page.displayName)}" />`
        : `<div class="zine-photo-fallback" aria-hidden="true">${escapeHtml(initials)}</div>`;
      return `<div class="zine-card">${zinePhoto}<div class="zine-scrub"><span class="zine-line" aria-hidden="true"></span><span>@${escapeHtml(rawSlug)}</span></div></div><h1>${escapeHtml(page.displayName)}</h1>${bioHtml}<section class="zine-stage">${linkButtonsHtml}${socialsHtml}</section>`;
    }

    if (layout === 'signature') {
      const subText = page.bioText.trim() || `@${rawSlug}`;
      return `${avatarHtml}<h1>${escapeHtml(page.displayName)}</h1><p class="bio">${escapeHtml(subText)}</p><section>${linkButtonsHtml}</section>${socialsHtml}`;
    }

    return `${avatarHtml}<h1>${escapeHtml(page.displayName)}</h1>${bioHtml}${socialsHtml}<section>${linkButtonsHtml}</section>`;
  })();

  const isIndexable =
    links.length > 0 || socials.length > 0 || Boolean(page.bioText.trim());
  const robots: 'index, follow' | 'noindex, nofollow' = isIndexable
    ? 'index, follow'
    : 'noindex, nofollow';
  if (!isIndexable) {
    c.header('X-Robots-Tag', 'noindex, nofollow');
  }

  const pageTitle = `${page.displayName} | SprintDm`;
  const description = page.bioText.trim() || `${page.displayName} (@${rawSlug}) links on SprintDM.`;
  const ogImage = hasAvatar ? safeAvatarUrl : `${assetBase}/og-image.png`;

  return c.html(
    bioShell({
      title: pageTitle,
      description,
      canonicalUrl,
      robots,
      faviconUrl: `${assetBase}/icon.svg`,
      ogType: 'profile',
      ogUrl: canonicalUrl,
      ogImage,
      twitterCard: hasAvatar ? 'summary' : 'summary_large_image',
      jsonLd: isIndexable
        ? {
            '@context': 'https://schema.org',
            '@type': 'ProfilePage',
            url: canonicalUrl,
            name: page.displayName,
            description,
            mainEntity: {
              '@type': 'Person',
              name: page.displayName,
              alternateName: `@${rawSlug}`,
              url: canonicalUrl,
              ...(hasAvatar ? { image: safeAvatarUrl } : {}),
              sameAs: socials
                .filter((s) => s.platform !== 'email')
                .map((s) => safeHref(s.url))
                .filter((u) => u !== '#'),
            },
          }
        : undefined,
      bg: tokens.bg,
      card: tokens.card,
      accent: tokens.accent,
      text: tokens.text,
      buttonText: tokens.buttonText,
      footerBg: tokens.footerBg,
      footerText: tokens.footerText,
      radius: tokens.radius,
      avatarRadius: tokens.avatarRadius,
      socialRadius: tokens.socialRadius,
      headingFont: tokens.headingFont,
      bodyFont: tokens.bodyFont,
      scheme: tokens.colorScheme,
      layoutStyle: tokens.layoutStyle,
      accentText: tokens.accentText,
      mainHtml,
      footerHtml,
    }),
  );
}

async function handleBioLinkClick(
  c: BioContext,
  rawSlugParam: string,
  linkId: string,
) {
  const rawSlug = rawSlugParam.replace(/^@+/, '').toLowerCase();
  const db = c.get('db');

  const [page] = await db
    .select()
    .from(linkInBioPages)
    .where(eq(linkInBioPages.slug, rawSlug))
    .limit(1);
  if (!page) return c.text('Not found', 404);

  const [link] = await db
    .select()
    .from(linkInBioLinks)
    .where(
      and(eq(linkInBioLinks.id, linkId), eq(linkInBioLinks.pageId, page.id)),
    )
    .limit(1);
  if (!link) return c.text('Link not found', 404);

  const userAgent = c.req.header('user-agent') ?? '';
  const isBot = BOT_UA_PATTERN.test(userAgent);
  let shouldCount = !isBot;
  if (shouldCount) {
    const ipHash = await hashIp(getClientIp(c));
    const hits = await c
      .get('adapters')
      .incrementCounter(`bio_click:${link.id}:${ipHash}`, 60);
    if (hits > 10) {
      shouldCount = false;
    }
  }

  if (shouldCount) {
    await db
      .update(linkInBioLinks)
      .set({ clicks: sql`${linkInBioLinks.clicks} + 1` })
      .where(eq(linkInBioLinks.id, link.id));

    const date = new Date().toISOString().slice(0, 10);
    await db
      .insert(dailyAnalytics)
      .values({
        date,
        userId: page.userId,
        igAccountId: page.igAccountId,
        ruleId: '__bio__',
        commentsMatched: 0,
        dmsSent: 0,
        followGatePrompts: 0,
        followGatePassed: 0,
        linkClicks: 1,
      })
      .onConflictDoUpdate({
        target: [dailyAnalytics.date, dailyAnalytics.igAccountId, dailyAnalytics.ruleId],
        set: { linkClicks: sql`${dailyAnalytics.linkClicks} + 1` },
      });
  }

  return c.redirect(safeHref(link.url), 302);
}

bioPublicRoutes.get('/:slug', async (c) => {
  const rawParam = c.req.param('slug');
  const config = c.get('config');
  if (shouldRedirectLegacyBio(c, config)) {
    const cleanSlug =
      normalizeBioSlug(rawParam) || rawParam.replace(/^@+/, '').toLowerCase();
    return c.redirect(buildPublicBioUrl(cleanSlug, config.siteUrl), 301);
  }
  return renderBioPageBySlug(c, rawParam);
});

bioPublicRoutes.get('/:slug/click/:linkId', async (c) => {
  return handleBioLinkClick(c, c.req.param('slug'), c.req.param('linkId'));
});

bioAtRoutes.get('/:handle', async (c, next) => {
  const handle = c.req.param('handle');
  if (!handle.startsWith('@')) return next();
  return renderBioPageBySlug(c, handle.slice(1));
});

bioAtRoutes.get('/:handle/click/:linkId', async (c, next) => {
  const handle = c.req.param('handle');
  if (!handle.startsWith('@')) return next();
  return handleBioLinkClick(c, handle.slice(1), c.req.param('linkId'));
});

bioSitemapRoutes.get('/sitemap-creators.xml', async (c) => {
  const db = c.get('db');
  const siteBase = c.get('config').siteUrl.replace(/\/$/, '');

  const pages = await db
    .select({
      slug: linkInBioPages.slug,
      updatedAt: linkInBioPages.updatedAt,
    })
    .from(linkInBioPages)
    .where(eq(linkInBioPages.isIndexable, 1))
    .orderBy(sql`${linkInBioPages.updatedAt} DESC`)
    .limit(5000);

  const urls = pages
    .map((p) => {
      const loc = escapeHtml(buildPublicBioUrl(p.slug, siteBase));
      const lastmod = new Date(p.updatedAt || Date.now()).toISOString().slice(0, 10);
      return `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${lastmod}</lastmod>\n    <changefreq>weekly</changefreq>\n  </url>`;
    })
    .join('\n');

  c.header('Content-Type', 'application/xml; charset=utf-8');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  c.header('Cache-Control', 'public, max-age=3600');
  return c.body(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`,
  );
});
