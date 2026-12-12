import { Hono } from 'hono';
import { eq, and, asc, sql } from 'drizzle-orm';
import { zValidator } from '@hono/zod-validator';
import { PLAN_POLICIES, updateBioSchema, type BioTheme } from '@sprintdm/shared';
import type { HonoVariables } from '../adapters/types.js';
import {
  users,
  igAccounts,
  linkInBioPages,
  linkInBioLinks,
  dailyAnalytics,
} from '../db/schema.js';
import { requireAuth } from '../lib/session.js';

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
      theme: JSON.parse(page.themeJson) as BioTheme,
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
  const effectiveTheme = allowCustomTheme
    ? input.theme
    : {
        bgColor: '#0B0C14',
        cardColor: '#171824',
        accentColor: '#612DF5',
        textColor: '#F5F5F7',
      };

  const now = Date.now();
  const [existingPage] = await db
    .select()
    .from(linkInBioPages)
    .where(eq(linkInBioPages.igAccountId, input.igAccountId))
    .limit(1);

  let pageId: string;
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

  await db.delete(linkInBioLinks).where(eq(linkInBioLinks.pageId, pageId));
  if (input.links.length > 0) {
    await db.insert(linkInBioLinks).values(
      input.links.map((l, idx) => ({
        id: l.id || crypto.randomUUID(),
        pageId,
        title: l.title,
        url: l.url,
        sortOrder: idx,
        clicks: 0,
        isActive: l.isActive ? 1 : 0,
      })),
    );
  }

  return c.json({ ok: true, slug: input.slug });
});

const BIO_THEME_DEFAULTS = {
  bgColor: '#0B0C14',
  cardColor: '#171824',
  accentColor: '#612DF5',
  textColor: '#F5F5F7',
} as const;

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
  <title>${escapeHtml(opts.title)}</title>
  ${description}
  <style>
    *{box-sizing:border-box}
    body{margin:0;min-height:100vh;background:${opts.bg};color:${opts.text};font-family:system-ui,-apple-system,"Segoe UI",sans-serif;display:flex;justify-content:center;padding:40px 16px}
    .wrap{width:100%;max-width:440px;text-align:center}
    .avatar{width:88px;height:88px;border-radius:9999px;object-fit:cover;border:3px solid ${opts.accent};margin:0 auto 14px;display:block;background:${opts.card}}
    h1{font-size:1.35rem;margin:0 0 8px;overflow-wrap:break-word}
    p{opacity:.8;margin:0 0 24px;font-size:.95rem;line-height:1.45;overflow-wrap:break-word}
    .btn{display:flex;align-items:center;justify-content:center;min-height:52px;width:100%;padding:14px 18px;margin-bottom:12px;border-radius:14px;background:${opts.card};color:${opts.text};text-decoration:none;font-weight:600;border:1px solid rgba(255,255,255,.09);transition:transform .12s,border-color .12s}
    .btn:hover{transform:translateY(-1px);border-color:${opts.accent}}
    .btn:focus-visible{outline:3px solid ${opts.accent};outline-offset:3px}
    .empty{opacity:.65;font-size:.95rem;margin:0 0 12px}
    .badge{margin-top:32px}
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
    return c.html(
      bioShell({
        title: 'Creator page not found | SprintDm',
        bg: BIO_THEME_DEFAULTS.bgColor,
        card: BIO_THEME_DEFAULTS.cardColor,
        accent: BIO_THEME_DEFAULTS.accentColor,
        text: BIO_THEME_DEFAULTS.textColor,
        bodyHtml: `<h1>Creator page not found</h1><p>Check the link and try again.</p><footer class="badge"><a href="${escapeHtml(config.appUrl)}">${SPEED_BADGE_SVG}<span>SprintDm</span></a></footer>`,
      }),
      404,
    );
  }

  const [owner] = await db
    .select({ plan: users.plan })
    .from(users)
    .where(eq(users.id, page.userId))
    .limit(1);

  await db
    .update(linkInBioPages)
    .set({ totalViews: sql`${linkInBioPages.totalViews} + 1` })
    .where(eq(linkInBioPages.id, page.id));

  const links = await db
    .select()
    .from(linkInBioLinks)
    .where(
      and(eq(linkInBioLinks.pageId, page.id), eq(linkInBioLinks.isActive, 1)),
    )
    .orderBy(asc(linkInBioLinks.sortOrder));

  const theme = JSON.parse(page.themeJson) as BioTheme;
  const bg = sanitizeHexColor(theme.bgColor, BIO_THEME_DEFAULTS.bgColor);
  const card = sanitizeHexColor(theme.cardColor, BIO_THEME_DEFAULTS.cardColor);
  const accent = sanitizeHexColor(theme.accentColor, BIO_THEME_DEFAULTS.accentColor);
  const text = sanitizeHexColor(theme.textColor, BIO_THEME_DEFAULTS.textColor);
  const apiBase = config.apiUrl.replace(/\/$/, '');

  const linkButtonsHtml = links.length
    ? links
        .map(
          (l) =>
            `<a class="btn" href="${escapeHtml(`${apiBase}/u/${encodeURIComponent(rawSlug)}/click/${encodeURIComponent(l.id)}`)}">${escapeHtml(l.title)}</a>`,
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
    ? `<p>${escapeHtml(page.bioText)}</p>`
    : '';

  return c.html(
    bioShell({
      title: `${page.displayName} | SprintDm`,
      description: page.bioText || undefined,
      bg,
      card,
      accent,
      text,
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
