import { Hono, type Context } from 'hono';
import { eq, and, desc, ne, inArray, isNull, sql } from 'drizzle-orm';
import { zValidator } from '@hono/zod-validator';
import {
  PLAN_POLICIES,
  createScheduledPostSchema,
  requestUploadUrlSchema,
  updateScheduledPostSchema,
} from '@sprintdm/shared';
import type { HonoVariables } from '../adapters/types.js';
import {
  automationRules,
  users,
  igAccounts,
  monthlyUsage,
  pendingUploads,
  scheduledPosts,
} from '../db/schema.js';
import { requireAuth } from '../lib/session.js';
import { createPresignedUploadUrl, deleteR2Objects } from '../lib/r2.js';
import {
  buildPublicMediaUrls,
  detachRulesForDeletedPost,
  findUnreferencedR2Keys,
  invalidateRuleAccountCache,
  isValidUserUploadKey,
  loadLinkedRulesByPostIds,
  parseR2Keys,
  syncRuleLinkFromPostAutoAttach,
  validateKeysMatchMediaType,
  type LinkedRuleSummary,
} from '../services/scheduler-links.js';

export const schedulerRoutes = new Hono<{ Variables: HonoVariables }>();

schedulerRoutes.use('*', requireAuth);

function serializeScheduledPost(
  p: typeof scheduledPosts.$inferSelect,
  r2PublicBaseUrl?: string,
  linkedRules: LinkedRuleSummary[] = [],
) {
  const r2Keys = parseR2Keys(p.r2KeysJson);
  const mediaUrls = buildPublicMediaUrls(r2Keys, p.status, r2PublicBaseUrl);

  return {
    id: p.id,
    igAccountId: p.igAccountId,
    mediaType: p.mediaType,
    r2Keys,
    mediaUrls,
    hasMedia: r2Keys.length > 0,
    slideCount: r2Keys.length,
    caption: p.caption,
    scheduledAt: p.scheduledAt,
    status: p.status,
    igMediaId: p.igMediaId,
    autoAttachRuleId: p.autoAttachRuleId,
    linkedRules,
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
  const linkedMap = await loadLinkedRulesByPostIds(db, userId, rows);
  return c.json({
    posts: rows.map((row) =>
      serializeScheduledPost(row, r2PublicBaseUrl, linkedMap.get(row.id) ?? []),
    ),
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

    const db = c.get('db');
    const [user] = await db
      .select({ plan: users.plan })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    const maxUploadsPerHour = user?.plan === 'lifetime' ? 200 : 60;
    const uploadCount = await c
      .get('adapters')
      .incrementCounter(`upload_hr:${userId}`, 3600);
    if (uploadCount > maxUploadsPerHour) {
      return c.json(
        { error: 'Too many media uploads this hour. Please try again shortly.' },
        429,
      );
    }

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

    const ext = extFromMime(input.contentType);
    const key = `uploads/${userId}/${crypto.randomUUID()}.${ext}`;
    const uploadUrl = await createPresignedUploadUrl(
      config,
      key,
      input.contentType,
      300,
      input.fileSizeBytes,
    );

    const now = Date.now();
    await db
      .insert(pendingUploads)
      .values({
        r2Key: key,
        userId,
        contentType: input.contentType,
        fileSizeBytes: input.fileSizeBytes,
        attachedAt: null,
        expiresAt: now + 24 * 60 * 60 * 1000,
        createdAt: now,
      })
      .onConflictDoNothing();

    return c.json({ uploadUrl, r2Key: key });
  },
);

async function handleDeleteUpload(
  c: Context<{ Variables: HonoVariables }>,
  rawKey: string | undefined,
) {
  const userId = c.get('userId')!;
  const key = rawKey?.trim() ?? '';
  if (!isValidUserUploadKey(key, userId)) {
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
  await c
    .get('db')
    .delete(pendingUploads)
    .where(and(eq(pendingUploads.r2Key, key), eq(pendingUploads.userId, userId)));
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
    if (!input.r2Keys.every((k) => isValidUserUploadKey(k, userId))) {
      return c.json({ error: 'Media keys do not belong to your uploads' }, 400);
    }

    const mediaKeyErr = validateKeysMatchMediaType(input.mediaType, input.r2Keys);
    if (mediaKeyErr) {
      return c.json({ error: mediaKeyErr }, 400);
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
      if (rule.mediaId && !input.confirmRetargetRule) {
        return c.json(
          {
            error:
              'This rule is already active on a published Instagram post. Confirm to move it to this scheduled post.',
            code: 'RULE_ALREADY_LIVE',
          },
          409,
        );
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
        metaChildIdsJson: null,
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

    await db
      .update(pendingUploads)
      .set({ attachedAt: Date.now() })
      .where(
        and(
          eq(pendingUploads.userId, userId),
          inArray(pendingUploads.r2Key, input.r2Keys),
        ),
      );

    if (input.autoAttachRuleId) {
      await syncRuleLinkFromPostAutoAttach(db, {
        postId: id,
        userId,
        igAccountId: input.igAccountId,
        caption: input.caption,
        oldRuleId: null,
        newRuleId: input.autoAttachRuleId,
      });
      await invalidateRuleAccountCache(db, c.get('adapters'), input.igAccountId);
    }

    const [created] = await db
      .select()
      .from(scheduledPosts)
      .where(eq(scheduledPosts.id, id))
      .limit(1);

    const linkedMap = created
      ? await loadLinkedRulesByPostIds(db, userId, [created])
      : new Map<string, LinkedRuleSummary[]>();

    return c.json(
      {
        post: serializeScheduledPost(
          created!,
          c.get('config').r2PublicBaseUrl,
          linkedMap.get(id) ?? [],
        ),
      },
      201,
    );
  },
);

schedulerRoutes.patch(
  '/:id',
  zValidator('json', updateScheduledPostSchema),
  async (c) => {
    const userId = c.get('userId')!;
    const postId = c.req.param('id');
    const input = c.req.valid('json');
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
      return c.json(
        { error: 'Post is currently publishing — try again in a moment.' },
        409,
      );
    }
    if (existing.status === 'published') {
      return c.json(
        {
          error:
            'Published posts cannot be edited in SprintDM. Edit directly in the Instagram app.',
        },
        409,
      );
    }

    const existingKeys = parseR2Keys(existing.r2KeysJson);
    const nextMediaType = input.mediaType ?? existing.mediaType;
    const nextR2Keys = input.r2Keys ?? existingKeys;
    const nextCaption = input.caption ?? existing.caption;
    const nextScheduledAt = input.scheduledAt ?? existing.scheduledAt;
    const nextStatus: 'draft' | 'scheduled' =
      existing.status === 'failed'
        ? (input.status ?? 'scheduled')
        : (input.status ?? (existing.status === 'draft' ? 'draft' : 'scheduled'));

    if (input.r2Keys !== undefined) {
      if (!input.r2Keys.every((k) => isValidUserUploadKey(k, userId))) {
        return c.json({ error: 'Media keys do not belong to your uploads' }, 400);
      }
    }

    const mediaKeyErr = validateKeysMatchMediaType(nextMediaType, nextR2Keys);
    if (mediaKeyErr) {
      return c.json({ error: mediaKeyErr }, 400);
    }

    const mustBeFuture =
      (existing.status === 'failed' && nextStatus === 'scheduled') ||
      (existing.status === 'draft' && nextStatus === 'scheduled') ||
      (input.scheduledAt !== undefined &&
        input.scheduledAt !== existing.scheduledAt &&
        nextStatus === 'scheduled');
    if (mustBeFuture && nextScheduledAt <= Date.now()) {
      return c.json({ error: 'scheduledAt must be in the future' }, 400);
    }

    const autoAttachChanged =
      input.autoAttachRuleId !== undefined &&
      input.autoAttachRuleId !== existing.autoAttachRuleId;
    const nextAutoAttachRuleId =
      input.autoAttachRuleId !== undefined
        ? input.autoAttachRuleId
        : existing.autoAttachRuleId;

    if (autoAttachChanged && nextAutoAttachRuleId) {
      const [rule] = await db
        .select()
        .from(automationRules)
        .where(eq(automationRules.id, nextAutoAttachRuleId))
        .limit(1);
      if (
        !rule ||
        rule.userId !== userId ||
        rule.igAccountId !== existing.igAccountId ||
        rule.triggerType !== 'comment'
      ) {
        return c.json(
          { error: 'autoAttachRuleId is not a comment rule on this account' },
          400,
        );
      }
      if (rule.mediaId && !input.confirmRetargetRule) {
        return c.json(
          {
            error:
              'This rule is already active on a published Instagram post. Confirm to move it to this scheduled post.',
            code: 'RULE_ALREADY_LIVE',
          },
          409,
        );
      }
    }

    const keysChanged =
      existingKeys.length !== nextR2Keys.length ||
      existingKeys.some((k, idx) => k !== nextR2Keys[idx]);
    const captionChanged = nextCaption !== existing.caption;
    const shouldResetMetaContainer =
      nextMediaType !== existing.mediaType ||
      captionChanged ||
      keysChanged ||
      Math.abs(nextScheduledAt - existing.scheduledAt) > 60 * 60_000 ||
      existing.status === 'failed';

    const now = Date.now();
    const updatedRows = await db
      .update(scheduledPosts)
      .set({
        mediaType: nextMediaType,
        r2KeysJson: JSON.stringify(nextR2Keys),
        caption: nextCaption,
        scheduledAt: nextScheduledAt,
        status: nextStatus,
        autoAttachRuleId: nextAutoAttachRuleId,
        ...(shouldResetMetaContainer
          ? {
              metaCreationId: null,
              metaChildIdsJson: null,
              containerCreatedAt: null,
            }
          : {}),
        ...(existing.status === 'failed' && nextStatus === 'scheduled'
          ? { errorMessage: null, retryCount: 0 }
          : {}),
        updatedAt: now,
      })
      .where(
        and(
          eq(scheduledPosts.id, postId),
          eq(scheduledPosts.userId, userId),
          inArray(scheduledPosts.status, ['draft', 'scheduled', 'failed']),
          eq(scheduledPosts.updatedAt, existing.updatedAt),
        ),
      )
      .returning();

    const updated = updatedRows[0];
    if (!updated) {
      return c.json(
        {
          error:
            'This post started publishing or was modified just now. Refresh and try again.',
        },
        409,
      );
    }

    if (captionChanged) {
      await db
        .update(automationRules)
        .set({
          mediaCaptionPreview: nextCaption ? nextCaption.slice(0, 180) : null,
          updatedAt: now,
        })
        .where(
          and(
            eq(automationRules.userId, userId),
            eq(automationRules.scheduledPostId, postId),
            isNull(automationRules.mediaId),
          ),
        );
    }

    if (autoAttachChanged) {
      await syncRuleLinkFromPostAutoAttach(db, {
        postId,
        userId,
        igAccountId: existing.igAccountId,
        caption: nextCaption,
        oldRuleId: existing.autoAttachRuleId,
        newRuleId: nextAutoAttachRuleId,
      });
    }

    if (captionChanged || autoAttachChanged) {
      await invalidateRuleAccountCache(
        db,
        c.get('adapters'),
        existing.igAccountId,
      );
    }

    if (keysChanged) {
      await db
        .update(pendingUploads)
        .set({ attachedAt: now })
        .where(
          and(
            eq(pendingUploads.userId, userId),
            inArray(pendingUploads.r2Key, nextR2Keys),
          ),
        );
      const removedKeys = existingKeys.filter((k) => !nextR2Keys.includes(k));
      const safeToDelete = await findUnreferencedR2Keys(
        db,
        userId,
        removedKeys,
        postId,
      );
      if (safeToDelete.length > 0) {
        await deleteR2Objects(c.get('config'), safeToDelete);
      }
    }

    const linkedMap = await loadLinkedRulesByPostIds(db, userId, [updated]);
    return c.json({
      post: serializeScheduledPost(
        updated,
        c.get('config').r2PublicBaseUrl,
        linkedMap.get(postId) ?? [],
      ),
    });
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

  // P2-13: Refund monthly scheduled-post quota when an unpublished post is deleted.
  if (existing.status === 'draft' || existing.status === 'scheduled') {
    const monthKey = new Date(existing.createdAt).toISOString().slice(0, 7);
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
  }

  const detachedRulesCount = await detachRulesForDeletedPost(db, existing);
  if (detachedRulesCount > 0 || existing.autoAttachRuleId) {
    await invalidateRuleAccountCache(db, c.get('adapters'), existing.igAccountId);
  }

  const safeToDelete = await findUnreferencedR2Keys(db, userId, r2Keys, postId);
  if (safeToDelete.length > 0) {
    await deleteR2Objects(c.get('config'), safeToDelete);
  }

  return c.json({ ok: true, detachedRulesCount });
});
