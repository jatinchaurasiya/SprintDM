import { Hono, type Context } from 'hono';
import { eq, and, desc, ne, sql } from 'drizzle-orm';
import { zValidator } from '@hono/zod-validator';
import {
  PLAN_POLICIES,
  createScheduledPostSchema,
  requestUploadUrlSchema,
} from '@sprintdm/shared';
import type { HonoVariables } from '../adapters/types.js';
import {
  automationRules,
  users,
  igAccounts,
  monthlyUsage,
  scheduledPosts,
} from '../db/schema.js';
import { safeJsonParse } from '../lib/db-errors.js';
import { requireAuth } from '../lib/session.js';
import { createPresignedUploadUrl, deleteR2Objects } from '../lib/r2.js';

export const schedulerRoutes = new Hono<{ Variables: HonoVariables }>();

schedulerRoutes.use('*', requireAuth);

function parseR2Keys(json: string): string[] {
  const parsed = safeJsonParse<unknown>(json, [], 'scheduler.r2KeysJson');
  return Array.isArray(parsed)
    ? parsed.filter((k): k is string => typeof k === 'string')
    : [];
}

function serializeScheduledPost(
  p: typeof scheduledPosts.$inferSelect,
  r2PublicBaseUrl?: string,
) {
  const r2Keys = parseR2Keys(p.r2KeysJson);
  const cleanBase = r2PublicBaseUrl?.trim().replace(/\/$/, '') ?? '';
  const hasSafeBase =
    cleanBase.startsWith('https://') || cleanBase.startsWith('http://');
  const mediaUrls =
    hasSafeBase && p.status !== 'published'
      ? r2Keys
          .filter((k) => k.startsWith('uploads/') && !k.includes('..'))
          .map((k) => `${cleanBase}/${k}`)
      : [];

  return {
    id: p.id,
    igAccountId: p.igAccountId,
    mediaType: p.mediaType,
    r2Keys,
    mediaUrls,
    caption: p.caption,
    scheduledAt: p.scheduledAt,
    status: p.status,
    igMediaId: p.igMediaId,
    autoAttachRuleId: p.autoAttachRuleId,
    errorMessage: p.errorMessage,
    retryCount: p.retryCount,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

function extFromMime(contentType: string): string {
  if (contentType === 'image/png') return 'png';
  if (contentType === 'image/webp') return 'webp';
  if (contentType === 'video/quicktime') return 'mov';
  if (contentType === 'video/mp4') return 'mp4';
  return 'jpg';
}

schedulerRoutes.get('/', async (c) => {
  const userId = c.get('userId')!;
  const igAccountId = c.req.query('igAccountId');
  const db = c.get('db');

  const rows = igAccountId
    ? await db
        .select()
        .from(scheduledPosts)
        .where(
          and(
            eq(scheduledPosts.userId, userId),
            eq(scheduledPosts.igAccountId, igAccountId),
          ),
        )
        .orderBy(desc(scheduledPosts.scheduledAt))
    : await db
        .select()
        .from(scheduledPosts)
        .where(eq(scheduledPosts.userId, userId))
        .orderBy(desc(scheduledPosts.scheduledAt));

  const r2PublicBaseUrl = c.get('config').r2PublicBaseUrl;
  return c.json({
    posts: rows.map((row) => serializeScheduledPost(row, r2PublicBaseUrl)),
  });
});

schedulerRoutes.post(
  '/upload-url',
  zValidator('json', requestUploadUrlSchema),
  async (c) => {
    const userId = c.get('userId')!;
    const input = c.req.valid('json');
    const config = c.get('config');

    if (!config.r2AccountId || !config.r2AccessKeyId) {
      return c.json({ error: 'Cloudflare R2 credentials not configured' }, 500);
    }

    const [acct] = await c
      .get('db')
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

    const ext = extFromMime(input.contentType);
    const key = `uploads/${userId}/${crypto.randomUUID()}.${ext}`;
    const uploadUrl = await createPresignedUploadUrl(
      config,
      key,
      input.contentType,
      300,
      input.fileSizeBytes,
    );

    return c.json({ uploadUrl, r2Key: key });
  },
);

async function handleDeleteUpload(
  c: Context<{ Variables: HonoVariables }>,
  rawKey: string | undefined,
) {
  const userId = c.get('userId')!;
  const key = rawKey?.trim() ?? '';
  const expectedPrefix = `uploads/${userId}/`;
  if (
    !key ||
    !key.startsWith(expectedPrefix) ||
    key.includes('..') ||
    !/^uploads\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9._-]+$/.test(key)
  ) {
    return c.json({ error: 'Invalid upload key' }, 400);
  }

  // Never delete an object already attached to a scheduled post.
  const userPosts = await c
    .get('db')
    .select({ r2KeysJson: scheduledPosts.r2KeysJson })
    .from(scheduledPosts)
    .where(eq(scheduledPosts.userId, userId));
  const isReferenced = userPosts.some((row) => parseR2Keys(row.r2KeysJson).includes(key));
  if (isReferenced) {
    return c.json({ error: 'Upload is attached to a scheduled post' }, 409);
  }

  await deleteR2Objects(c.get('config'), [key]);
  return c.json({ ok: true });
}

schedulerRoutes.delete('/uploads', async (c) => {
  const keyParam = c.req.query('key');
  let key = keyParam;
  if (!key) {
    const body = (await c.req.json().catch(() => null)) as { r2Key?: unknown } | null;
    if (body && typeof body.r2Key === 'string') key = body.r2Key;
  }
  return handleDeleteUpload(c, key);
});

schedulerRoutes.delete('/uploads/:key', async (c) => {
  const param = c.req.param('key');
  const userId = c.get('userId')!;
  const resolved = param.startsWith('uploads/')
    ? param
    : `uploads/${userId}/${param}`;
  return handleDeleteUpload(c, resolved);
});

schedulerRoutes.post(
  '/',
  zValidator('json', createScheduledPostSchema),
  async (c) => {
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

    // Media keys must belong to this user's uploads (never another tenant's).
    const keyPrefix = `uploads/${userId}/`;
    if (!input.r2Keys.every((k) => k.startsWith(keyPrefix))) {
      return c.json({ error: 'Media keys do not belong to your uploads' }, 400);
    }

    if (
      (input.mediaType === 'IMAGE' || input.mediaType === 'REELS') &&
      input.r2Keys.length !== 1
    ) {
      return c.json({ error: 'Image/Reel posts take exactly one media file' }, 400);
    }
    if (input.mediaType === 'CAROUSEL' && input.r2Keys.length < 2) {
      return c.json({ error: 'Carousel posts need at least two media files' }, 400);
    }

    if (input.scheduledAt <= Date.now()) {
      return c.json({ error: 'scheduledAt must be in the future' }, 400);
    }

    if (input.autoAttachRuleId) {
      const [rule] = await db
        .select()
        .from(automationRules)
        .where(eq(automationRules.id, input.autoAttachRuleId))
        .limit(1);
      if (
        !rule ||
        rule.userId !== userId ||
        rule.igAccountId !== input.igAccountId ||
        rule.triggerType !== 'comment'
      ) {
        return c.json({ error: 'autoAttachRuleId is not a comment rule on this account' }, 400);
      }
    }

    const monthKey = new Date().toISOString().slice(0, 7);
    await db
      .insert(monthlyUsage)
      .values({ userId, monthKey, dmsSent: 0, postsScheduled: 0 })
      .onConflictDoNothing();

    const limit = PLAN_POLICIES[user.plan].monthlyPostLimit;
    if (limit !== null) {
      const updated = await db
        .update(monthlyUsage)
        .set({ postsScheduled: sql`${monthlyUsage.postsScheduled} + 1` })
        .where(
          and(
            eq(monthlyUsage.userId, userId),
            eq(monthlyUsage.monthKey, monthKey),
            sql`${monthlyUsage.postsScheduled} < ${limit}`,
          ),
        )
        .returning({ postsScheduled: monthlyUsage.postsScheduled });
      if (updated.length === 0) {
        return c.json(
          {
            error: `Free plan allows up to ${limit} scheduled posts/month. Upgrade to Unlimited ($29).`,
          },
          403,
        );
      }
    } else {
      await db
        .update(monthlyUsage)
        .set({ postsScheduled: sql`${monthlyUsage.postsScheduled} + 1` })
        .where(
          and(
            eq(monthlyUsage.userId, userId),
            eq(monthlyUsage.monthKey, monthKey),
          ),
        );
    }

    const id = crypto.randomUUID();
    try {
      await db.insert(scheduledPosts).values({
        id,
        userId,
        igAccountId: input.igAccountId,
        mediaType: input.mediaType,
        r2KeysJson: JSON.stringify(input.r2Keys),
        caption: input.caption,
        scheduledAt: input.scheduledAt,
        status: 'scheduled',
        autoAttachRuleId: input.autoAttachRuleId ?? null,
        metaCreationId: null,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
    } catch (err) {
      // Roll back the quota slot consumed above so a failed insert is free.
      await db
        .update(monthlyUsage)
        .set({
          postsScheduled: sql`CASE WHEN ${monthlyUsage.postsScheduled} > 0 THEN ${monthlyUsage.postsScheduled} - 1 ELSE 0 END`,
        })
        .where(
          and(
            eq(monthlyUsage.userId, userId),
            eq(monthlyUsage.monthKey, monthKey),
          ),
        );
      throw err;
    }

    const [created] = await db
      .select()
      .from(scheduledPosts)
      .where(eq(scheduledPosts.id, id))
      .limit(1);

    return c.json(
      {
        post: serializeScheduledPost(created!, c.get('config').r2PublicBaseUrl),
      },
      201,
    );
  },
);

schedulerRoutes.delete('/:id', async (c) => {
  const userId = c.get('userId')!;
  const postId = c.req.param('id');
  const db = c.get('db');

  const [existing] = await db
    .select()
    .from(scheduledPosts)
    .where(
      and(eq(scheduledPosts.id, postId), eq(scheduledPosts.userId, userId)),
    )
    .limit(1);
  if (!existing) return c.json({ error: 'Scheduled post not found' }, 404);
  if (existing.status === 'publishing') {
    return c.json({ error: 'Post is currently publishing — try again in a moment' }, 409);
  }

  const r2Keys = parseR2Keys(existing.r2KeysJson);
  const deleted = await db
    .delete(scheduledPosts)
    .where(
      and(
        eq(scheduledPosts.id, postId),
        eq(scheduledPosts.userId, userId),
        ne(scheduledPosts.status, 'publishing'),
      ),
    )
    .returning({ id: scheduledPosts.id });

  if (deleted.length === 0) {
    return c.json(
      { error: 'Post is currently publishing — try again in a moment' },
      409,
    );
  }

  await deleteR2Objects(c.get('config'), r2Keys);

  return c.json({ ok: true });
});
