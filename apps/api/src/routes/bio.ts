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
        bgColor: '#09090b',
        cardColor: '#18181b',
        accentColor: '#7c3aed',
        textColor: '#fafafa',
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
    return c.html('<h1>Creator page not found</h1>', 404);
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
  const bg = escapeHtml(theme.bgColor || '#09090b');
  const card = escapeHtml(theme.cardColor || '#18181b');
  const accent = escapeHtml(theme.accentColor || '#7c3aed');
  const text = escapeHtml(theme.textColor || '#fafafa');
  const apiBase = config.apiUrl.replace(/\/$/, '');

  const linkButtonsHtml = links
    .map(
      (l) =>
        `<a class="btn" href="${escapeHtml(`${apiBase}/u/${encodeURIComponent(rawSlug)}/click/${encodeURIComponent(l.id)}`)}">${escapeHtml(l.title)}</a>`,
    )
    .join('\n');

  const badgeHtml =
    owner?.plan === 'free'
      ? `<footer class="badge"><a href="${escapeHtml(config.appUrl)}">⚡ Powered by SprintDM</a></footer>`
      : '';

  return c.html(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(page.displayName)} | SprintDM</title>
  <meta name="description" content="${escapeHtml(page.bioText)}" />
  <style>
    *{box-sizing:border-box}
    body{margin:0;min-height:100vh;background:${bg};color:${text};font-family:system-ui,-apple-system,sans-serif;display:flex;justify-content:center;padding:40px 16px}
    .wrap{width:100%;max-width:440px;text-align:center}
    .avatar{width:88px;height:88px;border-radius:9999px;object-fit:cover;border:3px solid ${accent};margin:0 auto 14px;display:block;background:${card}}
    h1{font-size:1.35rem;margin:0 0 8px}
    p{opacity:.8;margin:0 0 24px;font-size:.95rem;line-height:1.45}
    .btn{display:block;width:100%;padding:15px 18px;margin-bottom:12px;border-radius:14px;background:${card};color:${text};text-decoration:none;font-weight:600;border:1px solid rgba(255,255,255,.09);transition:transform .12s,border-color .12s}
    .btn:hover{transform:translateY(-1px);border-color:${accent}}
    .badge{margin-top:32px;font-size:.8rem;opacity:.65}
    .badge a{color:${text};text-decoration:none}
  </style>
</head>
<body>
  <main class="wrap">
    ${page.avatarUrl ? `<img class="avatar" src="${escapeHtml(safeHref(page.avatarUrl))}" alt="${escapeHtml(page.displayName)}" />` : ''}
    <h1>${escapeHtml(page.displayName)}</h1>
    <p>${escapeHtml(page.bioText)}</p>
    <section>${linkButtonsHtml}</section>
    ${badgeHtml}
  </main>
</body>
</html>`);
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
