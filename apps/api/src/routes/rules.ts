import { Hono } from 'hono';
import { eq, and, desc } from 'drizzle-orm';
import { zValidator } from '@hono/zod-validator';
import {
  PLAN_POLICIES,
  createRuleSchema,
  updateRuleSchema,
} from '@sprintdm/shared';
import type { HonoVariables } from '../adapters/types.js';
import { users, igAccounts, automationRules, capturedLeads } from '../db/schema.js';
import { safeJsonParse } from '../lib/db-errors.js';
import { requireAuth } from '../lib/session.js';
import { invalidateAccountCache } from '../services/automation.js';

export const ruleRoutes = new Hono<{ Variables: HonoVariables }>();

ruleRoutes.use('*', requireAuth);

function serializeRule(r: typeof automationRules.$inferSelect) {
  return {
    id: r.id,
    igAccountId: r.igAccountId,
    name: r.name,
    templateId: r.templateId,
    triggerType: r.triggerType,
    targetScope: r.targetScope,
    includeStories: r.includeStories === 1,
    mediaId: r.mediaId,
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

  return c.json({ rules: rows.map(serializeRule) });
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
      : (input.targetScope ?? (input.mediaId ? 'specific_media' : 'all_media'));
  const includeStories =
    input.triggerType === 'comment' && targetScope === 'all_media'
      ? input.includeStories !== false
      : false;
  const resolvedMediaId =
    input.triggerType === 'comment' && targetScope === 'specific_media'
      ? input.mediaId?.trim() || null
      : null;

  if (
    input.triggerType === 'comment' &&
    targetScope === 'specific_media' &&
    !resolvedMediaId
  ) {
    return c.json(
      { error: 'Pick a post or Reel or enter a Media ID.' },
      400,
    );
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
    mediaThumbnailUrl:
      targetScope === 'specific_media' ? (input.mediaThumbnailUrl ?? null) : null,
    mediaCaptionPreview:
      targetScope === 'specific_media' ? (input.mediaCaptionPreview ?? null) : null,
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

  await invalidateAccountCache(c.get('adapters'), acct.igUserId);
  const [created] = await db
    .select()
    .from(automationRules)
    .where(eq(automationRules.id, id))
    .limit(1);

  return c.json({ rule: serializeRule(created!) }, 201);
});

ruleRoutes.get('/leads', async (c) => {
  const userId = c.get('userId')!;
  const igAccountId = c.req.query('igAccountId');
  const db = c.get('db');

  const [leadRows, rulesRows] = await Promise.all([
    igAccountId
      ? db
          .select()
          .from(capturedLeads)
          .where(
            and(
              eq(capturedLeads.userId, userId),
              eq(capturedLeads.igAccountId, igAccountId),
            ),
          )
          .orderBy(desc(capturedLeads.createdAt))
          .limit(500)
      : db
          .select()
          .from(capturedLeads)
          .where(eq(capturedLeads.userId, userId))
          .orderBy(desc(capturedLeads.createdAt))
          .limit(500),
    db
      .select({ id: automationRules.id, name: automationRules.name })
      .from(automationRules)
      .where(eq(automationRules.userId, userId)),
  ]);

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
  });
});

ruleRoutes.get('/leads/export', async (c) => {
  const userId = c.get('userId')!;
  const igAccountId = c.req.query('igAccountId');
  const db = c.get('db');

  const [leadRows, rulesRows] = await Promise.all([
    igAccountId
      ? db
          .select()
          .from(capturedLeads)
          .where(
            and(
              eq(capturedLeads.userId, userId),
              eq(capturedLeads.igAccountId, igAccountId),
            ),
          )
          .orderBy(desc(capturedLeads.createdAt))
          .limit(5000)
      : db
          .select()
          .from(capturedLeads)
          .where(eq(capturedLeads.userId, userId))
          .orderBy(desc(capturedLeads.createdAt))
          .limit(5000),
    db
      .select({ id: automationRules.id, name: automationRules.name })
      .from(automationRules)
      .where(eq(automationRules.userId, userId)),
  ]);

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

  if (input.requireFollowGate && !policy.allowFollowGate) {
    return c.json(
      { error: 'Follow-Gate requires the Creator Unlimited ($29) plan.' },
      403,
    );
  }
  const nextTriggerType = input.triggerType ?? existing.triggerType;
  const nextTargetScope =
    nextTriggerType !== 'comment'
      ? ('specific_media' as const)
      : (input.targetScope ??
          (input.mediaId === null
            ? 'all_media'
            : input.mediaId !== undefined
              ? 'specific_media'
              : existing.targetScope));
  const nextMediaId =
    nextTriggerType !== 'comment' ||
    nextTargetScope === 'all_media' ||
    nextTargetScope === 'next_media'
      ? input.targetScope === 'next_media' || nextTargetScope === 'all_media'
        ? null
        : existing.mediaId
      : input.mediaId !== undefined
        ? input.mediaId
        : existing.mediaId;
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
    nextTargetScope === 'specific_media' &&
    !nextMediaId
  ) {
    return c.json(
      { error: 'Pick a post or Reel or enter a Media ID.' },
      400,
    );
  }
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

  await db
    .update(automationRules)
    .set({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.templateId !== undefined ? { templateId: input.templateId } : {}),
      triggerType: nextTriggerType,
      targetScope: nextTargetScope,
      includeStories: nextIncludeStories ? 1 : 0,
      mediaId: nextMediaId,
      ...(input.mediaThumbnailUrl !== undefined
        ? { mediaThumbnailUrl: input.mediaThumbnailUrl }
        : {}),
      ...(input.mediaCaptionPreview !== undefined
        ? { mediaCaptionPreview: input.mediaCaptionPreview }
        : {}),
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
      ...(input.captureEmail !== undefined
        ? { captureEmail: input.captureEmail ? 1 : 0 }
        : {}),
      ...(input.emailPrompt !== undefined
        ? { emailPrompt: input.emailPrompt }
        : {}),
      ...(input.requireFollowGate !== undefined
        ? { requireFollowGate: input.requireFollowGate ? 1 : 0 }
        : {}),
      ...(input.followGatePrompt !== undefined
        ? { followGatePrompt: input.followGatePrompt }
        : {}),
      ...(input.notFollowingMessage !== undefined
        ? { notFollowingMessage: input.notFollowingMessage }
        : {}),
      ...(input.reminderEnabled !== undefined
        ? { reminderEnabled: input.reminderEnabled ? 1 : 0 }
        : {}),
      ...(input.reminderDelayMinutes !== undefined
        ? { reminderDelayMinutes: input.reminderDelayMinutes }
        : {}),
      ...(input.reminderText !== undefined
        ? { reminderText: input.reminderText }
        : {}),
      ...(input.isEnabled !== undefined
        ? { isEnabled: input.isEnabled ? 1 : 0 }
        : {}),
      updatedAt: Date.now(),
    })
    .where(eq(automationRules.id, ruleId));

  const [acct] = await db
    .select({ igUserId: igAccounts.igUserId })
    .from(igAccounts)
    .where(eq(igAccounts.id, existing.igAccountId))
    .limit(1);
  if (acct) {
    await invalidateAccountCache(c.get('adapters'), acct.igUserId);
  }

  const [updated] = await db
    .select()
    .from(automationRules)
    .where(eq(automationRules.id, ruleId))
    .limit(1);
  return c.json({ rule: serializeRule(updated!) });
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

  await db.delete(automationRules).where(eq(automationRules.id, ruleId));
  const [acct] = await db
    .select({ igUserId: igAccounts.igUserId })
    .from(igAccounts)
    .where(eq(igAccounts.id, existing.igAccountId))
    .limit(1);
  if (acct) {
    await invalidateAccountCache(c.get('adapters'), acct.igUserId);
  }

  return c.json({ ok: true });
});
