import { Hono } from 'hono';
import { eq, and, asc, ne, sql } from 'drizzle-orm';
import { zValidator } from '@hono/zod-validator';
import {
  BIO_THEME_PRESETS,
  PLAN_POLICIES,
  updateBioSchema,
  type BioTheme,
  type BioThemePresetId,
} from '@sprintdm/shared';
import type { HonoVariables } from '../adapters/types.js';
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
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : '#';
  } catch {
    return '#';
  }
}

bioApiRoutes.use('*', requireAuth);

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

  const now = Date.now();
  const [existingPage] = await db
    .select()
    .from(linkInBioPages)
    .where(eq(linkInBioPages.igAccountId, input.igAccountId))
    .limit(1);

  let pageId: string;
  try {
    if (existingPage) {
      pageId = existingPage.id;
      await db
        .update(linkInBioPages)
        .set({
          slug: input.slug,
          displayName: input.displayName,
          bioText: input.bioText,
          themeJson: JSON.stringify(effectiveTheme),
          updatedAt: now,
        })
        .where(eq(linkInBioPages.id, pageId));
    } else {
      pageId = crypto.randomUUID();
      await db.insert(linkInBioPages).values({
        id: pageId,
        userId,
        igAccountId: input.igAccountId,
        slug: input.slug,
        displayName: input.displayName,
        bioText: input.bioText,
        avatarUrl: acct.profilePicUrl ?? null,
        themeJson: JSON.stringify(effectiveTheme),
        totalViews: 0,
        updatedAt: now,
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

  // Preserve accumulated click counts for links that survive the save.
  const existingLinks = await db
    .select({ id: linkInBioLinks.id, clicks: linkInBioLinks.clicks })
    .from(linkInBioLinks)
    .where(eq(linkInBioLinks.pageId, pageId));
  const clicksById = new Map(existingLinks.map((l) => [l.id, l.clicks]));

  await db.delete(linkInBioLinks).where(eq(linkInBioLinks.pageId, pageId));
  if (input.links.length > 0) {
    await db.insert(linkInBioLinks).values(
      input.links.map((l, idx) => ({
        id: l.id || crypto.randomUUID(),
        pageId,
        title: l.title,
        url: l.url,
        sortOrder: idx,
        clicks: l.id ? (clicksById.get(l.id) ?? 0) : 0,
        isActive: l.isActive ? 1 : 0,
      })),
    );
  }

  return c.json({ ok: true, slug: input.slug });
});

const BIO_FONT_STACKS = {
  sans: 'system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif',
  serif: 'Georgia,"Times New Roman",Times,serif',
  mono: 'ui-monospace,"SF Mono",Monaco,Consolas,"Liberation Mono",monospace',
} as const;

type BioPresetResolved = (typeof BIO_THEME_PRESETS)[BioThemePresetId] & {
  id: BioThemePresetId;
};

function resolveBioPreset(theme: BioTheme): BioPresetResolved {
  const id: BioThemePresetId =
    theme.preset && theme.preset in BIO_THEME_PRESETS ? theme.preset : 'ink';
  return { id, ...BIO_THEME_PRESETS[id] };
}

function sanitizeHexColor(value: string | undefined, fallback: string): string {
  return value && /^#[0-9a-fA-F]{6}$/.test(value) ? value : fallback;
}

function bioShell(opts: {
  title: string;
  description?: string;
  bg: string;
  card: string;
  accent: string;
  text: string;
  buttonText: string;
  radius: number;
  headingFont: string;
  bodyFont: string;
  scheme: 'dark' | 'light';
  avatarRadius: string;
  bodyHtml: string;
}): string {
  const description = opts.description
    ? `<meta name="description" content="${escapeHtml(opts.description)}" />`
    : '';
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta name="theme-color" content="${opts.bg}" />
  <meta name="color-scheme" content="${opts.scheme}" />
  <title>${escapeHtml(opts.title)}</title>
  ${description}
  <style>
    *{box-sizing:border-box}
    body{margin:0;min-height:100vh;background:${opts.bg};color:${opts.text};font-family:${opts.bodyFont};display:flex;justify-content:center;padding:48px 16px 40px}
    .wrap{width:100%;max-width:480px;text-align:center}
    .avatar{width:96px;height:96px;border-radius:${opts.avatarRadius};object-fit:cover;border:3px solid ${opts.accent};outline:1px solid color-mix(in srgb, ${opts.accent} 40%, transparent);outline-offset:4px;margin:0 auto 18px;display:block;background:${opts.card}}
    h1{font-family:${opts.headingFont};font-size:1.5rem;font-weight:600;letter-spacing:-0.01em;margin:0 0 8px;overflow-wrap:break-word}
    .bio{opacity:.78;margin:0 0 28px;font-size:.98rem;line-height:1.55;overflow-wrap:break-word}
    .btn{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:56px;width:100%;padding:16px 20px;margin-bottom:12px;border-radius:${opts.radius}px;background:${opts.card};color:${opts.buttonText};text-decoration:none;font-weight:600;font-size:1rem;text-align:left;border:1px solid color-mix(in srgb, ${opts.text} 12%, transparent);transition:transform .12s ease,border-color .12s ease}
    .btn .arrow{flex:0 0 auto;opacity:.5}
    .btn:hover{transform:translateY(-1px);border-color:${opts.accent}}
    .btn:focus-visible{outline:3px solid ${opts.accent};outline-offset:3px}
    .empty{border:1px dashed color-mix(in srgb, ${opts.text} 28%, transparent);border-radius:${opts.radius}px;padding:20px;opacity:.75;font-size:.95rem;margin:0 0 12px}
    .badge{margin-top:28px}
    .badge a{display:inline-flex;align-items:center;gap:8px;color:${opts.text};text-decoration:none;font-size:.8rem;opacity:.75}
    .badge a:focus-visible{outline:3px solid ${opts.accent};outline-offset:3px;border-radius:6px}
    @media (prefers-reduced-motion: reduce){
      .btn{transition:none}
      .btn:hover{transform:none}
    }
  </style>
</head>
<body>
  <main class="wrap">
    ${opts.bodyHtml}
  </main>
</body>
</html>`;
}

const SPEED_BADGE_SVG = `<svg width="26" height="18" viewBox="0 0 54 36" fill="none" aria-hidden="true"><defs><linearGradient id="bio-speed-grad" x1="2" y1="30" x2="50" y2="6" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#2625FF" /><stop offset="55%" stop-color="#5C1FFF" /><stop offset="100%" stop-color="#8924FF" /></linearGradient></defs><path d="M18 6 H34 C43.4 6 50 11.2 50 18 C50 24.8 43.4 30 34 30 H12.5 C11.1 30 10 28.9 10 27.5 C10 26.1 11.1 25 12.5 25 H33.5 C39.8 25 44.2 22 44.2 18 C44.2 14 39.8 11 33.5 11 H18 C16.6 11 15.5 9.9 15.5 8.5 C15.5 7.1 16.6 6 18 6 Z" fill="url(#bio-speed-grad)" /><rect x="2" y="15.5" width="27" height="5" rx="2.5" fill="url(#bio-speed-grad)" /><rect x="8" y="25" width="12" height="5" rx="2.5" fill="url(#bio-speed-grad)" /></svg>`;

const LINK_ARROW_SVG = `<svg class="arrow" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17L17 7M9 7h8v8" /></svg>`;

bioPublicRoutes.get('/:slug', async (c) => {
  const rawSlug = c.req.param('slug').replace(/^@/, '').toLowerCase();
  const db = c.get('db');
  const config = c.get('config');

  const [page] = await db
    .select()
    .from(linkInBioPages)
    .where(eq(linkInBioPages.slug, rawSlug))
    .limit(1);

  if (!page) {
    const ink = BIO_THEME_PRESETS.ink;
    return c.html(
      bioShell({
        title: 'Creator page not found | SprintDm',
        bg: ink.bgColor,
        card: ink.cardColor,
        accent: ink.accentColor,
        text: ink.textColor,
        buttonText: ink.textColor,
        radius: ink.radius,
        headingFont: BIO_FONT_STACKS[ink.headingFont],
        bodyFont: BIO_FONT_STACKS.sans,
        scheme: ink.colorScheme,
        avatarRadius: '9999px',
        bodyHtml: `<h1>Creator page not found</h1><p class="bio">Check the link and try again.</p><footer class="badge"><a href="${escapeHtml(config.appUrl)}">${SPEED_BADGE_SVG}<span>SprintDm</span></a></footer>`,
      }),
      404,
    );
  }

  const [owner] = await db
    .select({ plan: users.plan })
    .from(users)
    .where(eq(users.id, page.userId))
    .limit(1);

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
  const preset = resolveBioPreset(theme);
  const bg = sanitizeHexColor(theme.bgColor, preset.bgColor);
  const card = sanitizeHexColor(theme.cardColor, preset.cardColor);
  const accent = sanitizeHexColor(theme.accentColor, preset.accentColor);
  const text = sanitizeHexColor(theme.textColor, preset.textColor);
  const buttonText = preset.id === 'mono' ? bg : text;
  const apiBase = config.apiUrl.replace(/\/$/, '');

  const linkButtonsHtml = links.length
    ? links
        .map(
          (l) =>
            `<a class="btn" href="${escapeHtml(`${apiBase}/u/${encodeURIComponent(rawSlug)}/click/${encodeURIComponent(l.id)}`)}"><span>${escapeHtml(l.title)}</span>${LINK_ARROW_SVG}</a>`,
        )
        .join('\n')
    : '<p class="empty">No links yet.</p>';

  const badgeHtml =
    owner?.plan === 'free'
      ? `<footer class="badge"><a href="${escapeHtml(config.appUrl)}">${SPEED_BADGE_SVG}<span>Powered by SprintDM</span></a></footer>`
      : '';

  const avatarHtml = page.avatarUrl
    ? `<img class="avatar" src="${escapeHtml(safeHref(page.avatarUrl))}" alt="${escapeHtml(page.displayName)}" />`
    : '';
  const bioHtml = page.bioText
    ? `<p class="bio">${escapeHtml(page.bioText)}</p>`
    : '';

  return c.html(
    bioShell({
      title: `${page.displayName} | SprintDm`,
      description: page.bioText || undefined,
      bg,
      card,
      accent,
      text,
      buttonText,
      radius: preset.radius,
      headingFont: BIO_FONT_STACKS[preset.headingFont],
      bodyFont:
        preset.headingFont === 'mono'
          ? BIO_FONT_STACKS.mono
          : BIO_FONT_STACKS.sans,
      scheme: preset.colorScheme,
      avatarRadius: preset.radius <= 4 ? '10px' : '9999px',
      bodyHtml: `${avatarHtml}<h1>${escapeHtml(page.displayName)}</h1>${bioHtml}<section>${linkButtonsHtml}</section>${badgeHtml}`,
    }),
  );
});

bioPublicRoutes.get('/:slug/click/:linkId', async (c) => {
  const rawSlug = c.req.param('slug').replace(/^@/, '').toLowerCase();
  const linkId = c.req.param('linkId');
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

  return c.redirect(safeHref(link.url), 302);
});
