import { eq, and, sql } from 'drizzle-orm';
import {
  PLAN_POLICIES,
  META_PUBLIC_REPLY_HOURLY_SAFE_LIMIT,
  META_PRIVATE_REPLY_HOURLY_SAFE_LIMIT,
  type DmButton,
  type PlanTier,
} from '@sprintdm/shared';
import type { AppConfig, RuntimeAdapters } from '../adapters/types.js';
import type { AppDb } from '../db/index.js';
import {
  users,
  igAccounts,
  automationRules,
  monthlyUsage,
  dailyAnalytics,
  recentActivityLogs,
  processedEvents,
} from '../db/schema.js';
import { decryptSecret } from '../lib/crypto.js';
import {
  buildDmMessagePayload,
  checkUserFollowsCreator,
  MetaApiError,
  resolveGraphBaseUrl,
  sendDirectMessage,
  sendPrivateReplyToComment,
  sendPublicCommentReply,
} from './meta-graph.js';

interface CachedAccountContext {
  igAccountId: string;
  userId: string;
  igUserId: string;
  username: string;
  plan: PlanTier;
  accessTokenEncrypted: string;
  rules: Array<{
    id: string;
    triggerType: 'comment' | 'story_reply' | 'dm_keyword';
    mediaId: string | null;
    matchType: 'exact' | 'contains' | 'any';
    keywords: string[];
    publicReplies: string[];
    dmText: string;
    dmButtons: DmButton[];
    requireFollowGate: boolean;
    followGatePrompt: string;
    notFollowingMessage: string;
  }>;
}

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function monthKeyUtc(): string {
  return new Date().toISOString().slice(0, 7);
}

export async function invalidateAccountCache(
  adapters: RuntimeAdapters,
  igUserId: string,
): Promise<void> {
  await adapters.cacheDelete(`acct_ctx:${igUserId}`);
}

async function getAccountContext(
  db: AppDb,
  adapters: RuntimeAdapters,
  igUserId: string,
): Promise<CachedAccountContext | null> {
  const cacheKey = `acct_ctx:${igUserId}`;
  const cached = await adapters.cacheGet<CachedAccountContext>(cacheKey);
  if (cached) return cached;

  const [acct] = await db
    .select()
    .from(igAccounts)
    .where(and(eq(igAccounts.igUserId, igUserId), eq(igAccounts.isActive, 1)))
    .limit(1);
  if (!acct) return null;

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.id, acct.userId))
    .limit(1);
  if (!user) return null;

  const rules = await db
    .select()
    .from(automationRules)
    .where(
      and(
        eq(automationRules.igAccountId, acct.id),
        eq(automationRules.isEnabled, 1),
      ),
    );

  const ctx: CachedAccountContext = {
    igAccountId: acct.id,
    userId: user.id,
    igUserId: acct.igUserId,
    username: acct.username,
    plan: user.plan,
    accessTokenEncrypted: acct.accessTokenEncrypted,
    rules: rules.map((r) => ({
      id: r.id,
      triggerType: r.triggerType,
      mediaId: r.mediaId,
      matchType: r.matchType,
      keywords: JSON.parse(r.keywordsJson) as string[],
      publicReplies: JSON.parse(r.publicRepliesJson) as string[],
      dmText: r.dmText,
      dmButtons: JSON.parse(r.dmButtonsJson) as DmButton[],
      requireFollowGate: r.requireFollowGate === 1,
      followGatePrompt:
        r.followGatePrompt ||
        `Hey! Tap below to verify you follow @${acct.username} and unlock your link 👇`,
      notFollowingMessage:
        r.notFollowingMessage ||
        `Looks like you haven't followed @${acct.username} yet! Follow first and tap below to try again.`,
    })),
  };

  await adapters.cacheSet(cacheKey, ctx, 60);
  return ctx;
}

export function matchesRuleText(
  text: string,
  matchType: 'exact' | 'contains' | 'any',
  keywords: string[],
): boolean {
  const normalized = text.trim().toLowerCase();
  if (!normalized && matchType !== 'any') return false;
  if (matchType === 'any') return true;
  if (keywords.length === 0) return false;

  if (matchType === 'exact') {
    return keywords.some((kw) => normalized === kw.trim().toLowerCase());
  }
  return keywords.some((kw) => normalized.includes(kw.trim().toLowerCase()));
}

async function claimIdempotencyKey(
  db: AppDb,
  eventKey: string,
): Promise<boolean> {
  const inserted = await db
    .insert(processedEvents)
    .values({ eventKey, createdAt: Date.now() })
    .onConflictDoNothing()
    .returning({ eventKey: processedEvents.eventKey });
  return inserted.length > 0;
}

async function hasMonthlyDmQuota(
  db: AppDb,
  userId: string,
  plan: PlanTier,
): Promise<boolean> {
  const limit = PLAN_POLICIES[plan].monthlyDmLimit;
  if (limit === null) return true;
  const monthKey = monthKeyUtc();
  const [usage] = await db
    .select({ dmsSent: monthlyUsage.dmsSent })
    .from(monthlyUsage)
    .where(and(eq(monthlyUsage.userId, userId), eq(monthlyUsage.monthKey, monthKey)))
    .limit(1);
  return (usage?.dmsSent ?? 0) < limit;
}

async function incrementMonthlyDmQuota(
  db: AppDb,
  userId: string,
): Promise<void> {
  const monthKey = monthKeyUtc();
  await db
    .insert(monthlyUsage)
    .values({ userId, monthKey, dmsSent: 1, postsScheduled: 0 })
    .onConflictDoUpdate({
      target: [monthlyUsage.userId, monthlyUsage.monthKey],
      set: { dmsSent: sql`${monthlyUsage.dmsSent} + 1` },
    });
}

function formatMetaErrorForCreator(err: unknown): string {
  const raw = err instanceof Error ? err.message : 'Unknown Meta API error';
  if (raw.includes('disabled access to Instagram Direct Messaging')) {
    return "Instagram 'Allow access to messages' is OFF. Open Instagram App → Settings → Messages and story replies → Message controls → Connected tools → Turn ON Allow access to messages.";
  }
  return raw;
}

async function recordAnalyticsRollup(
  db: AppDb,
  params: {
    userId: string;
    igAccountId: string;
    ruleId: string;
    commentsMatched?: number;
    dmsSent?: number;
    followGatePrompts?: number;
    followGatePassed?: number;
  },
): Promise<void> {
  const date = todayUtc();
  await db
    .insert(dailyAnalytics)
    .values({
      date,
      userId: params.userId,
      igAccountId: params.igAccountId,
      ruleId: params.ruleId,
      commentsMatched: params.commentsMatched ?? 0,
      dmsSent: params.dmsSent ?? 0,
      followGatePrompts: params.followGatePrompts ?? 0,
      followGatePassed: params.followGatePassed ?? 0,
      linkClicks: 0,
    })
    .onConflictDoUpdate({
      target: [dailyAnalytics.date, dailyAnalytics.igAccountId, dailyAnalytics.ruleId],
      set: {
        commentsMatched: sql`${dailyAnalytics.commentsMatched} + ${params.commentsMatched ?? 0}`,
        dmsSent: sql`${dailyAnalytics.dmsSent} + ${params.dmsSent ?? 0}`,
        followGatePrompts: sql`${dailyAnalytics.followGatePrompts} + ${params.followGatePrompts ?? 0}`,
        followGatePassed: sql`${dailyAnalytics.followGatePassed} + ${params.followGatePassed ?? 0}`,
      },
    });
}

async function logActivity(
  db: AppDb,
  params: {
    userId: string;
    igAccountId: string;
    ruleId?: string;
    eventType:
      | 'comment_dm'
      | 'story_dm'
      | 'dm_keyword'
      | 'follow_gate_pass'
      | 'follow_gate_fail'
      | 'error';
    commenterUsername?: string;
    triggerText?: string;
    status: 'sent' | 'waiting_follow' | 'skipped_quota' | 'failed';
    errorDetail?: string;
  },
): Promise<void> {
  await db.insert(recentActivityLogs).values({
    id: crypto.randomUUID(),
    userId: params.userId,
    igAccountId: params.igAccountId,
    ruleId: params.ruleId ?? null,
    eventType: params.eventType,
    commenterUsername: params.commenterUsername ?? null,
    triggerText: params.triggerText ? params.triggerText.slice(0, 140) : null,
    status: params.status,
    errorDetail: params.errorDetail ?? null,
    createdAt: Date.now(),
  });
}

export interface CommentWebhookPayload {
  igUserId: string;
  commentId: string;
  mediaId: string;
  commenterId: string;
  commenterUsername?: string;
  text: string;
}

export async function processCommentEvent(
  db: AppDb,
  config: AppConfig,
  adapters: RuntimeAdapters,
  event: CommentWebhookPayload,
): Promise<void> {
  // Never respond to creator's own comments
  if (event.commenterId === event.igUserId) return;

  const ctx = await getAccountContext(db, adapters, event.igUserId);
  if (!ctx) return;

  // Prefer post-specific rules before global (mediaId === null) rules
  const commentRules = ctx.rules.filter((r) => r.triggerType === 'comment');
  const specificMatch = commentRules.find(
    (r) =>
      r.mediaId === event.mediaId &&
      matchesRuleText(event.text, r.matchType, r.keywords),
  );
  const globalMatch =
    PLAN_POLICIES[ctx.plan].allowGlobalRule
      ? commentRules.find(
          (r) =>
            r.mediaId === null &&
            matchesRuleText(event.text, r.matchType, r.keywords),
        )
      : undefined;

  const rule = specificMatch ?? globalMatch;
  // Drop non-matching comments immediately without DB writes
  if (!rule) return;

  const claimed = await claimIdempotencyKey(
    db,
    `meta:comment:${event.commentId}`,
  );
  if (!claimed) return;

  const hasQuota = await hasMonthlyDmQuota(db, ctx.userId, ctx.plan);
  if (!hasQuota) {
    await logActivity(db, {
      userId: ctx.userId,
      igAccountId: ctx.igAccountId,
      ruleId: rule.id,
      eventType: 'comment_dm',
      commenterUsername: event.commenterUsername,
      triggerText: event.text,
      status: 'skipped_quota',
      errorDetail: 'Monthly Free tier limit (2,500 DMs) reached',
    });
    return;
  }

  const token = await decryptSecret(
    ctx.accessTokenEncrypted,
    config.tokenEncryptionKey,
  );
  const graphBaseUrl = resolveGraphBaseUrl(config);

  // Guard hourly private reply cap (700/hr safe buffer below Meta's 750/hr)
  const dmHourlyCount = await adapters.incrementCounter(
    `dm_hr:${ctx.igUserId}`,
    3600,
  );
  if (dmHourlyCount > META_PRIVATE_REPLY_HOURLY_SAFE_LIMIT) {
    await adapters.enqueue({
      type: 'PROCESS_COMMENT',
      payload: event as unknown as Record<string, unknown>,
      delayMs: 120_000,
    });
    return;
  }

  try {
    // 1. Optional Public Reply (suppressed above 150/hr to protect BUC 200/hr limit)
    if (rule.publicReplies.length > 0) {
      const publicCount = await adapters.incrementCounter(
        `pub_hr:${ctx.igUserId}`,
        3600,
      );
      if (publicCount <= META_PUBLIC_REPLY_HOURLY_SAFE_LIMIT) {
        const idx = Math.floor(Math.random() * rule.publicReplies.length);
        const replyText = rule.publicReplies[idx];
        if (replyText) {
          await sendPublicCommentReply(
            event.commentId,
            replyText,
            token,
            config.metaGraphVersion,
            graphBaseUrl,
          ).catch((pubErr) => {
            console.warn('Public comment reply failed:', pubErr);
          });
        }
      }
    }

    // 2. Private Reply (Direct DM vs 2-Step Follow-Gate)
    if (rule.requireFollowGate && PLAN_POLICIES[ctx.plan].allowFollowGate) {
      await sendPrivateReplyToComment(
        ctx.igUserId,
        event.commentId,
        {
          attachment: {
            type: 'template',
            payload: {
              template_type: 'button',
              text: rule.followGatePrompt,
              buttons: [
                {
                  type: 'postback',
                  title: 'Verify & Unlock',
                  payload: `FOLLOW_GATE:${rule.id}:${event.commentId}`,
                },
              ],
            },
          },
        },
        token,
        config.metaGraphVersion,
        graphBaseUrl,
      );

      await incrementMonthlyDmQuota(db, ctx.userId);
      await recordAnalyticsRollup(db, {
        userId: ctx.userId,
        igAccountId: ctx.igAccountId,
        ruleId: rule.id,
        commentsMatched: 1,
        dmsSent: 1,
        followGatePrompts: 1,
      });
      await logActivity(db, {
        userId: ctx.userId,
        igAccountId: ctx.igAccountId,
        ruleId: rule.id,
        eventType: 'comment_dm',
        commenterUsername: event.commenterUsername,
        triggerText: event.text,
        status: 'waiting_follow',
      });
    } else {
      const footer = PLAN_POLICIES[ctx.plan].dmBrandingFooter;
      const payload = buildDmMessagePayload(
        `${rule.dmText}${footer}`,
        rule.dmButtons,
      );
      await sendPrivateReplyToComment(
        ctx.igUserId,
        event.commentId,
        payload,
        token,
        config.metaGraphVersion,
        graphBaseUrl,
      );

      await incrementMonthlyDmQuota(db, ctx.userId);
      await recordAnalyticsRollup(db, {
        userId: ctx.userId,
        igAccountId: ctx.igAccountId,
        ruleId: rule.id,
        commentsMatched: 1,
        dmsSent: 1,
      });
      await logActivity(db, {
        userId: ctx.userId,
        igAccountId: ctx.igAccountId,
        ruleId: rule.id,
        eventType: 'comment_dm',
        commenterUsername: event.commenterUsername,
        triggerText: event.text,
        status: 'sent',
      });
    }
  } catch (err) {
    if (err instanceof MetaApiError && err.isRateLimited) {
      await adapters.enqueue({
        type: 'PROCESS_COMMENT',
        payload: event as unknown as Record<string, unknown>,
        delayMs: 120_000,
      });
      return;
    }
    await logActivity(db, {
      userId: ctx.userId,
      igAccountId: ctx.igAccountId,
      ruleId: rule.id,
      eventType: 'error',
      commenterUsername: event.commenterUsername,
      triggerText: event.text,
      status: 'failed',
      errorDetail: formatMetaErrorForCreator(err),
    });
  }
}

export interface PostbackWebhookPayload {
  igUserId: string;
  senderIgsid: string;
  payload: string;
  mid: string;
}

export async function processFollowGatePostback(
  db: AppDb,
  config: AppConfig,
  adapters: RuntimeAdapters,
  event: PostbackWebhookPayload,
): Promise<void> {
  if (!event.payload.startsWith('FOLLOW_GATE:')) return;
  const [, ruleId] = event.payload.split(':');
  if (!ruleId) return;

  const claimed = await claimIdempotencyKey(db, `meta:postback:${event.mid}`);
  if (!claimed) return;

  const ctx = await getAccountContext(db, adapters, event.igUserId);
  if (!ctx) return;

  const rule = ctx.rules.find((r) => r.id === ruleId);
  if (!rule) return;

  const token = await decryptSecret(
    ctx.accessTokenEncrypted,
    config.tokenEncryptionKey,
  );
  const graphBaseUrl = resolveGraphBaseUrl(config);

  try {
    const profile = await checkUserFollowsCreator(
      event.senderIgsid,
      token,
      config.metaGraphVersion,
      graphBaseUrl,
    );

    if (profile.isFollowing) {
      const dmPayload = buildDmMessagePayload(rule.dmText, rule.dmButtons);
      await sendDirectMessage(
        ctx.igUserId,
        event.senderIgsid,
        dmPayload,
        token,
        config.metaGraphVersion,
        graphBaseUrl,
      );
      await recordAnalyticsRollup(db, {
        userId: ctx.userId,
        igAccountId: ctx.igAccountId,
        ruleId: rule.id,
        dmsSent: 1,
        followGatePassed: 1,
      });
      await logActivity(db, {
        userId: ctx.userId,
        igAccountId: ctx.igAccountId,
        ruleId: rule.id,
        eventType: 'follow_gate_pass',
        commenterUsername: profile.username,
        status: 'sent',
      });
    } else {
      await sendDirectMessage(
        ctx.igUserId,
        event.senderIgsid,
        {
          attachment: {
            type: 'template',
            payload: {
              template_type: 'button',
              text: rule.notFollowingMessage,
              buttons: [
                {
                  type: 'postback',
                  title: "I'm Following — Retry",
                  payload: event.payload,
                },
              ],
            },
          },
        },
        token,
        config.metaGraphVersion,
        graphBaseUrl,
      );
      await logActivity(db, {
        userId: ctx.userId,
        igAccountId: ctx.igAccountId,
        ruleId: rule.id,
        eventType: 'follow_gate_fail',
        commenterUsername: profile.username,
        status: 'waiting_follow',
      });
    }
  } catch (err) {
    await logActivity(db, {
      userId: ctx.userId,
      igAccountId: ctx.igAccountId,
      ruleId: rule.id,
      eventType: 'error',
      status: 'failed',
      errorDetail: err instanceof Error ? err.message : 'Follow-gate error',
    });
  }
}

export interface DirectMessageWebhookPayload {
  igUserId: string;
  senderIgsid: string;
  mid: string;
  text: string;
  isStoryReply: boolean;
}

export async function processMessagingTextEvent(
  db: AppDb,
  config: AppConfig,
  adapters: RuntimeAdapters,
  event: DirectMessageWebhookPayload,
): Promise<void> {
  if (event.senderIgsid === event.igUserId) return;

  const ctx = await getAccountContext(db, adapters, event.igUserId);
  if (!ctx) return;

  const targetTrigger = event.isStoryReply ? 'story_reply' : 'dm_keyword';
  const rule = ctx.rules.find(
    (r) =>
      r.triggerType === targetTrigger &&
      matchesRuleText(event.text, r.matchType, r.keywords),
  );
  if (!rule) return;

  const claimed = await claimIdempotencyKey(db, `meta:msg:${event.mid}`);
  if (!claimed) return;

  const hasQuota = await hasMonthlyDmQuota(db, ctx.userId, ctx.plan);
  if (!hasQuota) return;

  const token = await decryptSecret(
    ctx.accessTokenEncrypted,
    config.tokenEncryptionKey,
  );
  const graphBaseUrl = resolveGraphBaseUrl(config);
  const footer = PLAN_POLICIES[ctx.plan].dmBrandingFooter;

  try {
    await sendDirectMessage(
      ctx.igUserId,
      event.senderIgsid,
      buildDmMessagePayload(`${rule.dmText}${footer}`, rule.dmButtons),
      token,
      config.metaGraphVersion,
      graphBaseUrl,
    );

    await incrementMonthlyDmQuota(db, ctx.userId);
    await recordAnalyticsRollup(db, {
      userId: ctx.userId,
      igAccountId: ctx.igAccountId,
      ruleId: rule.id,
      dmsSent: 1,
    });
    await logActivity(db, {
      userId: ctx.userId,
      igAccountId: ctx.igAccountId,
      ruleId: rule.id,
      eventType: event.isStoryReply ? 'story_dm' : 'dm_keyword',
      triggerText: event.text,
      status: 'sent',
    });
  } catch (err) {
    await logActivity(db, {
      userId: ctx.userId,
      igAccountId: ctx.igAccountId,
      ruleId: rule.id,
      eventType: 'error',
      triggerText: event.text,
      status: 'failed',
      errorDetail: formatMetaErrorForCreator(err),
    });
  }
}
