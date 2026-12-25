import { Hono } from 'hono';
import { eq, and, desc, inArray, isNull, sql } from 'drizzle-orm';
import { zValidator } from '@hono/zod-validator';
import {
  PLAN_POLICIES,
  createRuleSchema,
  updateRuleSchema,
} from '@sprintdm/shared';
import type { HonoVariables } from '../adapters/types.js';
import type { AppDb } from '../db/index.js';
import {
  users,
  igAccounts,
  automationRules,
  capturedLeads,
  scheduledPosts,
} from '../db/schema.js';
import { safeJsonParse } from '../lib/db-errors.js';
import { requireAuth } from '../lib/session.js';
import { invalidateAccountCache } from '../services/automation.js';
import {
  reconcileRuleWithPublishedPost,
  serializeScheduledPostSummary,
  syncPostAutoAttachPointerAfterRuleChange,
  type SerializedScheduledPostSummary,
} from '../services/scheduler-links.js';

export const ruleRoutes = new Hono<{ Variables: HonoVariables }>();

ruleRoutes.use('*', requireAuth);

function serializeRule(
  r: typeof automationRules.$inferSelect,
  scheduledPost: SerializedScheduledPostSummary | null = null,
) {
  return {
    id: r.id,
    igAccountId: r.igAccountId,
    name: r.name,
    templateId: r.templateId,
    triggerType: r.triggerType,
    targetScope: r.targetScope,
    includeStories: r.includeStories === 1,
    mediaId: r.mediaId,
    scheduledPostId: r.scheduledPostId,
    scheduledPost,
    mediaThumbnailUrl: r.mediaThumbnailUrl,
    mediaCaptionPreview: r.mediaCaptionPreview,
    matchType: r.matchType,
    keywords: safeJsonParse<string[]>(r.keywordsJson, [], `rule:${r.id}.keywords`),
    publicReplies: safeJsonParse<string[]>(
      r.publicRepliesJson,
      [],
      `rule:${r.id}.publicReplies`,
    ),
    dmText: r.dmText,
    dmButtons: safeJsonParse<Array<{ title: string; url: string }>>(
      r.dmButtonsJson,
      [],
      `rule:${r.id}.dmButtons`,
    ),
    captureEmail: r.captureEmail === 1,
    emailPrompt: r.emailPrompt,
    requireFollowGate: r.requireFollowGate === 1,
    followGatePrompt: r.followGatePrompt,
    notFollowingMessage: r.notFollowingMessage,
    reminderEnabled: r.reminderEnabled === 1,
    reminderDelayMinutes: r.reminderDelayMinutes,
    reminderText: r.reminderText,
    isEnabled: r.isEnabled === 1,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

async function serializeRulesWithPosts(
  db: AppDb,
  userId: string,
  rows: Array<typeof automationRules.$inferSelect>,
  r2PublicBaseUrl?: string,
) {
  const postIds = Array.from(
    new Set(
      rows
        .map((r) => r.scheduledPostId)
        .filter((id): id is string => Boolean(id)),
    ),
  );
  const postMap = new Map<string, SerializedScheduledPostSummary>();
  if (postIds.length > 0) {
    const CHUNK_SIZE = 80;
    for (let i = 0; i < postIds.length; i += CHUNK_SIZE) {
      const chunk = postIds.slice(i, i + CHUNK_SIZE);
      const postRows = await db
        .select()
        .from(scheduledPosts)
        .where(
          and(
            eq(scheduledPosts.userId, userId),
            inArray(scheduledPosts.id, chunk),
          ),
        );
      for (const p of postRows) {
        postMap.set(p.id, serializeScheduledPostSummary(p, r2PublicBaseUrl));
      }
    }
  }
  return rows.map((r) =>
    serializeRule(
      r,
      r.scheduledPostId ? (postMap.get(r.scheduledPostId) ?? null) : null,
    ),
  );
}

function escapeCsvCell(raw: string): string {
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

ruleRoutes.get('/', async (c) => {
  const userId = c.get('userId')!;
  const igAccountId = c.req.query('igAccountId');
  const db = c.get('db');

  const rows = igAccountId
    ? await db
        .select()
        .from(automationRules)
        .where(
          and(
            eq(automationRules.userId, userId),
            eq(automationRules.igAccountId, igAccountId),
          ),
        )
        .orderBy(desc(automationRules.createdAt))
    : await db
        .select()
        .from(automationRules)
        .where(eq(automationRules.userId, userId))
        .orderBy(desc(automationRules.createdAt));

  const rules = await serializeRulesWithPosts(
    db,
    userId,
    rows,
    c.get('config').r2PublicBaseUrl,
  );
  return c.json({ rules });
});

ruleRoutes.post('/', zValidator('json', createRuleSchema), async (c) => {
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

  const policy = PLAN_POLICIES[user.plan];
  if (input.requireFollowGate && !policy.allowFollowGate) {
    return c.json(
      { error: 'Follow-Gate requires the Creator Unlimited ($29) plan.' },
      403,
    );
  }
  const targetScope =
    input.triggerType !== 'comment'
      ? ('specific_media' as const)
      : (input.targetScope ??
          (input.mediaId || input.scheduledPostId ? 'specific_media' : 'all_media'));
  const includeStories =
    input.triggerType === 'comment' && targetScope === 'all_media'
      ? input.includeStories !== false
      : false;

  let resolvedMediaId: string | null = null;
  let resolvedScheduledPostId: string | null = null;
  let resolvedThumbnailUrl: string | null = null;
  let resolvedCaptionPreview: string | null = null;
  let linkedPostStatus: typeof scheduledPosts.$inferSelect['status'] | null = null;

  if (input.triggerType === 'comment' && targetScope === 'specific_media') {
    if (input.scheduledPostId?.trim()) {
      const [post] = await db
        .select()
        .from(scheduledPosts)
        .where(
          and(
            eq(scheduledPosts.id, input.scheduledPostId.trim()),
            eq(scheduledPosts.userId, userId),
            eq(scheduledPosts.igAccountId, input.igAccountId),
          ),
        )
        .limit(1);
      if (!post) {
        return c.json(
          { error: 'Selected scheduled post was not found on this Instagram account.' },
          404,
        );
      }
      if (post.status === 'failed') {
        return c.json(
          {
            error:
              'This scheduled post failed to publish. Edit and reschedule it first.',
          },
          400,
        );
      }
      resolvedScheduledPostId = post.id;
      linkedPostStatus = post.status;
      resolvedMediaId =
        post.status === 'published' && post.igMediaId ? post.igMediaId : null;
      resolvedThumbnailUrl = null;
      resolvedCaptionPreview =
        input.mediaCaptionPreview ??
        (post.caption ? post.caption.slice(0, 180) : null);
    } else {
      resolvedMediaId = input.mediaId?.trim() || null;
      resolvedThumbnailUrl = input.mediaThumbnailUrl ?? null;
      resolvedCaptionPreview = input.mediaCaptionPreview ?? null;
    }

    if (!resolvedMediaId && !resolvedScheduledPostId) {
      return c.json(
        { error: 'Pick a published post, a scheduled Reel, or enter a Media ID.' },
        400,
      );
    }
  }
  if (
    input.triggerType === 'comment' &&
    targetScope === 'all_media' &&
    !policy.allowGlobalRule
  ) {
    return c.json(
      { error: 'Every-Post global triggers require the Creator Unlimited ($29) plan.' },
      403,
    );
  }
  if (input.matchType !== 'any' && input.keywords.length === 0) {
    return c.json(
      { error: 'Add at least one keyword for this match mode.' },
      400,
    );
  }

  const now = Date.now();
  const id = crypto.randomUUID();
  const cappedReplies = input.publicReplies.slice(0, policy.maxPublicReplies);

  await db.insert(automationRules).values({
    id,
    userId,
    igAccountId: input.igAccountId,
    name: input.name,
    templateId: input.templateId ?? null,
    triggerType: input.triggerType,
    targetScope,
    includeStories: includeStories ? 1 : 0,
    mediaId: resolvedMediaId,
    scheduledPostId: resolvedScheduledPostId,
    mediaThumbnailUrl: resolvedThumbnailUrl,
    mediaCaptionPreview: resolvedCaptionPreview,
    matchType: input.matchType,
    keywordsJson: JSON.stringify(input.keywords),
    publicRepliesJson: JSON.stringify(cappedReplies),
    dmText: input.dmText,
    dmButtonsJson: JSON.stringify(input.dmButtons),
    captureEmail: input.captureEmail ? 1 : 0,
    emailPrompt: input.emailPrompt ?? null,
    requireFollowGate: input.requireFollowGate ? 1 : 0,
    followGatePrompt: input.followGatePrompt ?? null,
    notFollowingMessage: input.notFollowingMessage ?? null,
    reminderEnabled: input.reminderEnabled ? 1 : 0,
    reminderDelayMinutes: input.reminderDelayMinutes,
    reminderText: input.reminderText ?? null,
    isEnabled: input.isEnabled ? 1 : 0,
    createdAt: now,
    updatedAt: now,
  });

  if (resolvedScheduledPostId) {
    if (linkedPostStatus !== 'published') {
      await db
        .update(scheduledPosts)
        .set({ autoAttachRuleId: id, updatedAt: now })
        .where(
          and(
            eq(scheduledPosts.id, resolvedScheduledPostId),
            isNull(scheduledPosts.autoAttachRuleId),
          ),
        );
    }
    if (!resolvedMediaId) {
      await reconcileRuleWithPublishedPost(db, c.get('adapters'), {
        ruleId: id,
        scheduledPostId: resolvedScheduledPostId,
        igUserId: acct.igUserId,
        igAppScopedId: acct.igAppScopedId,
      });
    }
  }

  await invalidateAccountCache(
    c.get('adapters'),
    acct.igUserId,
    acct.igAppScopedId,
  );
  const [created] = await db
    .select()
    .from(automationRules)
    .where(eq(automationRules.id, id))
    .limit(1);

  const [serialized] = await serializeRulesWithPosts(
    db,
    userId,
    created ? [created] : [],
    c.get('config').r2PublicBaseUrl,
  );

  return c.json({ rule: serialized }, 201);
});

ruleRoutes.get('/leads', async (c) => {
  const userId = c.get('userId')!;
  const igAccountId = c.req.query('igAccountId');
  const requestedLimit = Number(c.req.query('limit') ?? '200');
  const requestedOffset = Number(c.req.query('offset') ?? '0');
  const limit = Math.min(Math.max(1, Math.floor(requestedLimit || 200)), 500);
  const offset = Math.max(0, Math.floor(requestedOffset || 0));
  const db = c.get('db');

  const leadFilter = igAccountId
    ? and(
        eq(capturedLeads.userId, userId),
        eq(capturedLeads.igAccountId, igAccountId),
      )
    : eq(capturedLeads.userId, userId);

  const [leadRows, countRows, rulesRows] = await Promise.all([
    db
      .select()
      .from(capturedLeads)
      .where(leadFilter)
      .orderBy(desc(capturedLeads.createdAt))
      .limit(limit)
      .offset(offset),
    db
      .select({ count: sql<number>`COUNT(*)` })
      .from(capturedLeads)
      .where(leadFilter),
    db
      .select({ id: automationRules.id, name: automationRules.name })
      .from(automationRules)
      .where(eq(automationRules.userId, userId)),
  ]);

  const total = Number(countRows[0]?.count ?? 0);
  const ruleNameMap = new Map(rulesRows.map((r) => [r.id, r.name]));
  return c.json({
    leads: leadRows.map((l) => ({
      id: l.id,
      igAccountId: l.igAccountId,
      ruleId: l.ruleId,
      ruleName: l.ruleId ? (ruleNameMap.get(l.ruleId) ?? 'Deleted rule') : 'Direct DM',
      username: l.username,
      email: l.email,
      createdAt: l.createdAt,
    })),
    pagination: {
      limit,
      offset,
      total,
      hasMore: offset + leadRows.length < total,
    },
  });
});

ruleRoutes.get('/leads/export', async (c) => {
  const userId = c.get('userId')!;
  const igAccountId = c.req.query('igAccountId');
  const db = c.get('db');
  const EXPORT_CAP = 5000;

  const leadFilter = igAccountId
    ? and(
        eq(capturedLeads.userId, userId),
        eq(capturedLeads.igAccountId, igAccountId),
      )
    : eq(capturedLeads.userId, userId);

  const [leadRowsPlus, countRows, rulesRows] = await Promise.all([
    db
      .select()
      .from(capturedLeads)
      .where(leadFilter)
      .orderBy(desc(capturedLeads.createdAt))
      .limit(EXPORT_CAP + 1),
    db
      .select({ count: sql<number>`COUNT(*)` })
      .from(capturedLeads)
      .where(leadFilter),
    db
      .select({ id: automationRules.id, name: automationRules.name })
      .from(automationRules)
      .where(eq(automationRules.userId, userId)),
  ]);

  const truncated = leadRowsPlus.length > EXPORT_CAP;
  const leadRows = truncated ? leadRowsPlus.slice(0, EXPORT_CAP) : leadRowsPlus;
  const totalCount = Number(countRows[0]?.count ?? leadRows.length);
  c.header('X-Total-Count', String(totalCount));
  c.header('X-Truncated', truncated ? 'true' : 'false');

  const ruleNameMap = new Map(rulesRows.map((r) => [r.id, r.name]));
  const lines = [
    'Email,Username,Automation Rule,Captured At (UTC)',
    ...leadRows.map((l) => {
      const ruleName = l.ruleId ? (ruleNameMap.get(l.ruleId) ?? 'Deleted rule') : '';
      const iso = new Date(l.createdAt).toISOString();
      return [
        escapeCsvCell(l.email),
        escapeCsvCell(l.username ?? ''),
        escapeCsvCell(ruleName),
        escapeCsvCell(iso),
      ].join(',');
    }),
  ];

  c.header('Content-Type', 'text/csv; charset=utf-8');
  c.header('Content-Disposition', 'attachment; filename="sprintdm-leads.csv"');
  return c.body(lines.join('\r\n'));
});

ruleRoutes.patch('/:id', zValidator('json', updateRuleSchema), async (c) => {
  const userId = c.get('userId')!;
  const ruleId = c.req.param('id');
  const input = c.req.valid('json');
  const db = c.get('db');

  const [existing] = await db
    .select()
    .from(automationRules)
    .where(
      and(eq(automationRules.id, ruleId), eq(automationRules.userId, userId)),
    )
    .limit(1);
  if (!existing) return c.json({ error: 'Rule not found' }, 404);

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  const policy = PLAN_POLICIES[user?.plan ?? 'free'];

  const nextRequireFollowGate =
    input.requireFollowGate !== undefined
      ? input.requireFollowGate
      : existing.requireFollowGate === 1;
  if (input.requireFollowGate && !policy.allowFollowGate) {
    return c.json(
      { error: 'Follow-Gate requires the Creator Unlimited ($29) plan.' },
      403,
    );
  }
  const nextCaptureEmail =
    input.captureEmail !== undefined
      ? input.captureEmail
      : existing.captureEmail === 1;
  const nextEmailPrompt =
    input.emailPrompt !== undefined ? input.emailPrompt : existing.emailPrompt;
  if (nextCaptureEmail && !nextEmailPrompt?.trim()) {
    return c.json(
      { error: 'Enter the message asking for their email address.' },
      400,
    );
  }

  const nextDmButtons =
    input.dmButtons !== undefined
      ? input.dmButtons
      : safeJsonParse<Array<{ title: string; url: string }>>(
          existing.dmButtonsJson,
          [],
          `rule:${existing.id}.dmButtons`,
        );
  const nextReminderEnabled =
    input.reminderEnabled !== undefined
      ? input.reminderEnabled
      : existing.reminderEnabled === 1;
  if (nextReminderEnabled && nextDmButtons.length === 0) {
    return c.json(
      { error: 'Add a destination button URL to track clicks for the reminder.' },
      400,
    );
  }

  const nextMatchType = input.matchType ?? existing.matchType;
  const nextKeywords =
    input.keywords !== undefined
      ? input.keywords
      : safeJsonParse<string[]>(
          existing.keywordsJson,
          [],
          `rule:${existing.id}.keywords`,
        );
  if (
    (input.matchType !== undefined || input.keywords !== undefined) &&
    nextMatchType !== 'any' &&
    nextKeywords.length === 0
  ) {
    return c.json(
      { error: 'Add at least one keyword for this match mode.' },
      400,
    );
  }

  const nextTriggerType = input.triggerType ?? existing.triggerType;
  const nextTargetScope =
    nextTriggerType !== 'comment'
      ? ('specific_media' as const)
      : (input.targetScope ??
          (input.scheduledPostId
            ? 'specific_media'
            : input.mediaId === null && input.scheduledPostId === undefined
              ? existing.scheduledPostId
                ? 'specific_media'
                : 'all_media'
              : input.mediaId !== undefined && input.mediaId !== null
                ? 'specific_media'
                : existing.targetScope));

  let nextMediaId: string | null = null;
  let nextScheduledPostId: string | null = null;
  let nextThumbnailUrl: string | null = null;
  let nextCaptionPreview: string | null = null;
  let linkedPostStatus: typeof scheduledPosts.$inferSelect['status'] | null = null;

  if (nextTriggerType === 'comment' && nextTargetScope === 'specific_media') {
    if (typeof input.scheduledPostId === 'string' && input.scheduledPostId.trim()) {
      const targetPostId = input.scheduledPostId.trim();
      const [post] = await db
        .select()
        .from(scheduledPosts)
        .where(
          and(
            eq(scheduledPosts.id, targetPostId),
            eq(scheduledPosts.userId, userId),
            eq(scheduledPosts.igAccountId, existing.igAccountId),
          ),
        )
        .limit(1);
      if (!post) {
        return c.json(
          { error: 'Selected scheduled post was not found on this Instagram account.' },
          404,
        );
      }
      const isNewLink = targetPostId !== existing.scheduledPostId;
      if (post.status === 'failed' && isNewLink) {
        return c.json(
          {
            error:
              'This scheduled post failed to publish. Edit and reschedule it first.',
          },
          400,
        );
      }
      nextScheduledPostId = post.id;
      linkedPostStatus = post.status;
      if (post.status === 'published' && post.igMediaId) {
        nextMediaId = post.igMediaId;
      } else if (isNewLink || input.mediaId === null) {
        nextMediaId = null;
      } else {
        nextMediaId = existing.mediaId;
      }
      nextThumbnailUrl = isNewLink ? null : existing.mediaThumbnailUrl;
      nextCaptionPreview =
        input.mediaCaptionPreview !== undefined
          ? input.mediaCaptionPreview
          : post.caption
            ? post.caption.slice(0, 180)
            : existing.mediaCaptionPreview;
    } else if (input.scheduledPostId === null) {
      nextScheduledPostId = null;
      nextMediaId =
        input.mediaId !== undefined ? input.mediaId : existing.mediaId;
      nextThumbnailUrl =
        input.mediaThumbnailUrl !== undefined
          ? input.mediaThumbnailUrl
          : nextMediaId !== existing.mediaId
            ? null
            : existing.mediaThumbnailUrl;
      nextCaptionPreview =
        input.mediaCaptionPreview !== undefined
          ? input.mediaCaptionPreview
          : nextMediaId !== existing.mediaId
            ? null
            : existing.mediaCaptionPreview;
    } else {
      // input.scheduledPostId === undefined
      if (input.mediaId !== undefined && input.mediaId !== existing.mediaId) {
        nextMediaId = input.mediaId;
        nextScheduledPostId = null;
        nextThumbnailUrl =
          input.mediaThumbnailUrl !== undefined ? input.mediaThumbnailUrl : null;
        nextCaptionPreview =
          input.mediaCaptionPreview !== undefined ? input.mediaCaptionPreview : null;
      } else {
        nextMediaId = existing.mediaId;
        nextScheduledPostId = existing.scheduledPostId;
        nextThumbnailUrl =
          input.mediaThumbnailUrl !== undefined
            ? input.mediaThumbnailUrl
            : existing.mediaThumbnailUrl;
        nextCaptionPreview =
          input.mediaCaptionPreview !== undefined
            ? input.mediaCaptionPreview
            : existing.mediaCaptionPreview;
      }
    }

    if (!nextMediaId && !nextScheduledPostId) {
      return c.json(
        { error: 'Pick a published post, a scheduled Reel, or enter a Media ID.' },
        400,
      );
    }
  }

  const nextIncludeStories =
    nextTriggerType === 'comment' && nextTargetScope === 'all_media'
      ? input.includeStories !== undefined
        ? input.includeStories
        : existing.targetScope === 'all_media'
          ? existing.includeStories === 1
          : true
      : false;

  if (
    nextTriggerType === 'comment' &&
    nextTargetScope === 'all_media' &&
    !policy.allowGlobalRule
  ) {
    return c.json(
      { error: 'Every-Post global triggers require the Creator Unlimited ($29) plan.' },
      403,
    );
  }

  const now = Date.now();
  await db
    .update(automationRules)
    .set({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.templateId !== undefined ? { templateId: input.templateId } : {}),
      triggerType: nextTriggerType,
      targetScope: nextTargetScope,
      includeStories: nextIncludeStories ? 1 : 0,
      mediaId: nextMediaId,
      scheduledPostId: nextScheduledPostId,
      mediaThumbnailUrl: nextThumbnailUrl,
      mediaCaptionPreview: nextCaptionPreview,
      ...(input.matchType !== undefined ? { matchType: input.matchType } : {}),
      ...(input.keywords !== undefined
        ? { keywordsJson: JSON.stringify(input.keywords) }
        : {}),
      ...(input.publicReplies !== undefined
        ? {
            publicRepliesJson: JSON.stringify(
              input.publicReplies.slice(0, policy.maxPublicReplies),
            ),
          }
        : {}),
      ...(input.dmText !== undefined ? { dmText: input.dmText } : {}),
      ...(input.dmButtons !== undefined
        ? { dmButtonsJson: JSON.stringify(input.dmButtons) }
        : {}),
      captureEmail: nextCaptureEmail ? 1 : 0,
      ...(input.emailPrompt !== undefined
        ? { emailPrompt: input.emailPrompt }
        : {}),
      requireFollowGate: nextRequireFollowGate ? 1 : 0,
      ...(input.followGatePrompt !== undefined
        ? { followGatePrompt: input.followGatePrompt }
        : {}),
      ...(input.notFollowingMessage !== undefined
        ? { notFollowingMessage: input.notFollowingMessage }
        : {}),
      reminderEnabled: nextReminderEnabled ? 1 : 0,
      ...(input.reminderDelayMinutes !== undefined
        ? { reminderDelayMinutes: input.reminderDelayMinutes }
        : {}),
      ...(input.reminderText !== undefined
        ? { reminderText: input.reminderText }
        : {}),
      ...(input.isEnabled !== undefined
        ? { isEnabled: input.isEnabled ? 1 : 0 }
        : {}),
      updatedAt: now,
    })
    .where(eq(automationRules.id, ruleId));

  // Sync scheduled_posts.auto_attach_rule_id when rule link changed
  if (existing.scheduledPostId !== nextScheduledPostId) {
    await syncPostAutoAttachPointerAfterRuleChange(
      db,
      userId,
      existing.scheduledPostId,
      ruleId,
    );
    if (nextScheduledPostId && linkedPostStatus !== 'published') {
      await db
        .update(scheduledPosts)
        .set({ autoAttachRuleId: ruleId, updatedAt: now })
        .where(
          and(
            eq(scheduledPosts.id, nextScheduledPostId),
            isNull(scheduledPosts.autoAttachRuleId),
          ),
        );
    }
  } else if (
    !nextScheduledPostId &&
    (nextTriggerType !== 'comment' ||
      nextTargetScope !== 'specific_media' ||
      (input.mediaId !== undefined && input.mediaId !== existing.mediaId))
  ) {
    // Also clean up any legacy auto_attach_rule_id pointing at this rule
    await syncPostAutoAttachPointerAfterRuleChange(db, userId, null, ruleId);
  }

  const [acct] = await db
    .select({
      igUserId: igAccounts.igUserId,
      igAppScopedId: igAccounts.igAppScopedId,
    })
    .from(igAccounts)
    .where(eq(igAccounts.id, existing.igAccountId))
    .limit(1);
  if (acct) {
    if (nextScheduledPostId && !nextMediaId) {
      await reconcileRuleWithPublishedPost(db, c.get('adapters'), {
        ruleId,
        scheduledPostId: nextScheduledPostId,
        igUserId: acct.igUserId,
        igAppScopedId: acct.igAppScopedId,
      });
    }
    await invalidateAccountCache(
      c.get('adapters'),
      acct.igUserId,
      acct.igAppScopedId,
    );
  }

  const [updated] = await db
    .select()
    .from(automationRules)
    .where(eq(automationRules.id, ruleId))
    .limit(1);
  const [serialized] = await serializeRulesWithPosts(
    db,
    userId,
    updated ? [updated] : [],
    c.get('config').r2PublicBaseUrl,
  );
  return c.json({ rule: serialized });
});

ruleRoutes.delete('/:id', async (c) => {
  const userId = c.get('userId')!;
  const ruleId = c.req.param('id');
  const db = c.get('db');

  const [existing] = await db
    .select()
    .from(automationRules)
    .where(
      and(eq(automationRules.id, ruleId), eq(automationRules.userId, userId)),
    )
    .limit(1);
  if (!existing) return c.json({ error: 'Rule not found' }, 404);

  await syncPostAutoAttachPointerAfterRuleChange(
    db,
    userId,
    existing.scheduledPostId,
    ruleId,
  );
  await db.delete(automationRules).where(eq(automationRules.id, ruleId));
  const [acct] = await db
    .select({
      igUserId: igAccounts.igUserId,
      igAppScopedId: igAccounts.igAppScopedId,
    })
    .from(igAccounts)
    .where(eq(igAccounts.id, existing.igAccountId))
    .limit(1);
  if (acct) {
    await invalidateAccountCache(
      c.get('adapters'),
      acct.igUserId,
      acct.igAppScopedId,
    );
  }

  return c.json({ ok: true });
});
