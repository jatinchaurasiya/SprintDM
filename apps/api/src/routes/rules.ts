import { Hono } from 'hono';
import { eq, and, desc } from 'drizzle-orm';
import { zValidator } from '@hono/zod-validator';
import {
  PLAN_POLICIES,
  createRuleSchema,
  updateRuleSchema,
} from '@sprintdm/shared';
import type { HonoVariables } from '../adapters/types.js';
import { users, igAccounts, automationRules } from '../db/schema.js';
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
    triggerType: r.triggerType,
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
    requireFollowGate: r.requireFollowGate === 1,
    followGatePrompt: r.followGatePrompt,
    notFollowingMessage: r.notFollowingMessage,
    isEnabled: r.isEnabled === 1,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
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
  if (
    input.triggerType === 'comment' &&
    input.mediaId === null &&
    !policy.allowGlobalRule
  ) {
    return c.json(
      { error: 'Any-Post global triggers require the Creator Unlimited ($29) plan.' },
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
    triggerType: input.triggerType,
    mediaId: input.mediaId,
    mediaThumbnailUrl: input.mediaThumbnailUrl ?? null,
    mediaCaptionPreview: input.mediaCaptionPreview ?? null,
    matchType: input.matchType,
    keywordsJson: JSON.stringify(input.keywords),
    publicRepliesJson: JSON.stringify(cappedReplies),
    dmText: input.dmText,
    dmButtonsJson: JSON.stringify(input.dmButtons),
    requireFollowGate: input.requireFollowGate ? 1 : 0,
    followGatePrompt: input.followGatePrompt ?? null,
    notFollowingMessage: input.notFollowingMessage ?? null,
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
  if (input.mediaId === null && !policy.allowGlobalRule) {
    return c.json(
      { error: 'Any-Post global triggers require the Creator Unlimited ($29) plan.' },
      403,
    );
  }

  await db
    .update(automationRules)
    .set({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.triggerType !== undefined
        ? { triggerType: input.triggerType }
        : {}),
      ...(input.mediaId !== undefined ? { mediaId: input.mediaId } : {}),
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
      ...(input.requireFollowGate !== undefined
        ? { requireFollowGate: input.requireFollowGate ? 1 : 0 }
        : {}),
      ...(input.followGatePrompt !== undefined
        ? { followGatePrompt: input.followGatePrompt }
        : {}),
      ...(input.notFollowingMessage !== undefined
        ? { notFollowingMessage: input.notFollowingMessage }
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
