import { eq, and, lt, isNull, sql } from 'drizzle-orm';
import {
  PLAN_POLICIES,
  META_PUBLIC_REPLY_HOURLY_SAFE_LIMIT,
  META_PRIVATE_REPLY_HOURLY_SAFE_LIMIT,
  matchesRuleText,
  type DmButton,
  type PlanTier,
  type RuleTargetScope,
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
  fetchMediaDetails,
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
  tokenMode: 'instagram' | 'unified';
  accessTokenEncrypted: string;
  rules: Array<{
    id: string;
    triggerType: 'comment' | 'story_reply' | 'dm_keyword';
    targetScope: RuleTargetScope;
    includeStories: boolean;
    mediaId: string | null;
    matchType: 'exact' | 'contains' | 'any';
    keywords: string[];
    publicReplies: string[];
    dmText: string;
    dmButtons: DmButton[];
    requireFollowGate: boolean;
    followGatePrompt: string;
    notFollowingMessage: string;
    createdAt: number;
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
  if (cached) {
    // Re-verify active flag on cache hit so disconnected or deactivated
    // accounts stop firing immediately without waiting for TTL expiry.
    const [activeRow] = await db
      .select({ isActive: igAccounts.isActive })
      .from(igAccounts)
      .where(eq(igAccounts.id, cached.igAccountId))
      .limit(1);
    if (!activeRow || activeRow.isActive !== 1) {
      await adapters.cacheDelete(cacheKey);
      return null;
    }
    return cached;
  }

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

  const parsedRules: CachedAccountContext['rules'] = [];
  for (const r of rules) {
    try {
      const keywords = JSON.parse(r.keywordsJson);
      const publicReplies = JSON.parse(r.publicRepliesJson);
      const dmButtons = JSON.parse(r.dmButtonsJson);
      if (
        !Array.isArray(keywords) ||
        !Array.isArray(publicReplies) ||
        !Array.isArray(dmButtons)
      ) {
        console.warn(`[automation] Skipping rule ${r.id} with non-array JSON fields`);
        continue;
      }
      parsedRules.push({
        id: r.id,
        triggerType: r.triggerType,
        targetScope: r.targetScope,
        includeStories: r.includeStories === 1,
        mediaId: r.mediaId,
        matchType: r.matchType,
        keywords: keywords as string[],
        publicReplies: publicReplies as string[],
        dmText: r.dmText,
        dmButtons: dmButtons as DmButton[],
        requireFollowGate: r.requireFollowGate === 1,
        followGatePrompt:
          r.followGatePrompt ||
          `Hey! Tap below to verify you follow @${acct.username} and unlock your link 👇`,
        notFollowingMessage:
          r.notFollowingMessage ||
          `Looks like you haven't followed @${acct.username} yet! Follow first and tap below to try again.`,
        createdAt: r.createdAt,
      });
    } catch (err) {
      console.warn(`[automation] Skipping rule ${r.id} due to corrupt JSON:`, err);
    }
  }

  const ctx: CachedAccountContext = {
    igAccountId: acct.id,
    userId: user.id,
    igUserId: acct.igUserId,
    username: acct.username,
    plan: user.plan,
    tokenMode: acct.tokenMode,
    accessTokenEncrypted: acct.accessTokenEncrypted,
    rules: parsedRules,
  };

  await adapters.cacheSet(cacheKey, ctx, 15);
  return ctx;
}

export { matchesRuleText };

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

async function releaseIdempotencyKey(
  db: AppDb,
  eventKey: string,
): Promise<void> {
  await db.delete(processedEvents).where(eq(processedEvents.eventKey, eventKey));
}

/**
 * Atomically reserve one monthly DM slot. Returns false when the plan limit
 * is already reached. Callers release the reservation when delivery fails
 * or is deferred, so failed sends never consume quota.
 */
async function reserveMonthlyDmQuota(
  db: AppDb,
  userId: string,
  plan: PlanTier,
): Promise<boolean> {
  const limit = PLAN_POLICIES[plan].monthlyDmLimit;
  const monthKey = monthKeyUtc();
  await db
    .insert(monthlyUsage)
    .values({ userId, monthKey, dmsSent: 0, postsScheduled: 0 })
    .onConflictDoNothing();

  const where =
    limit === null
      ? and(eq(monthlyUsage.userId, userId), eq(monthlyUsage.monthKey, monthKey))
      : and(
          eq(monthlyUsage.userId, userId),
          eq(monthlyUsage.monthKey, monthKey),
          lt(monthlyUsage.dmsSent, limit),
        );
  const updated = await db
    .update(monthlyUsage)
    .set({ dmsSent: sql`${monthlyUsage.dmsSent} + 1` })
    .where(where)
    .returning({ dmsSent: monthlyUsage.dmsSent });
  return updated.length > 0;
}

async function releaseMonthlyDmQuota(db: AppDb, userId: string): Promise<void> {
  const monthKey = monthKeyUtc();
  await db
    .update(monthlyUsage)
    .set({
      dmsSent: sql`CASE WHEN ${monthlyUsage.dmsSent} > 0 THEN ${monthlyUsage.dmsSent} - 1 ELSE 0 END`,
    })
    .where(and(eq(monthlyUsage.userId, userId), eq(monthlyUsage.monthKey, monthKey)));
}

function formatMetaErrorForCreator(err: unknown): string {
  const raw = err instanceof Error ? err.message : 'Unknown Meta API error';
  if (raw.includes('disabled access to Instagram Direct Messaging')) {
    return "Instagram 'Allow access to messages' is OFF. Open Instagram App → Settings → Messages and story replies → Message controls → Connected tools → Turn ON Allow access to messages.";
  }
  return raw;
}

async function handleMetaFailure(
  db: AppDb,
  adapters: RuntimeAdapters,
  ctx: Pick<CachedAccountContext, 'igAccountId' | 'igUserId' | 'username'>,
  err: unknown,
): Promise<string> {
  if (err instanceof MetaApiError && err.isTokenInvalid) {
    await db
      .update(igAccounts)
      .set({ isActive: 0 })
      .where(eq(igAccounts.id, ctx.igAccountId));
    await invalidateAccountCache(adapters, ctx.igUserId);
    console.error(
      `[automation] Instagram token invalid (code 190) for @${ctx.username} (${ctx.igUserId}); account deactivated. Reconnect Instagram to resume.`,
    );
    return 'Instagram access token expired or was revoked. Reconnect your Instagram account from the workspace header.';
  }
  return formatMetaErrorForCreator(err);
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

  const graphBaseUrl = resolveGraphBaseUrl(config, ctx.tokenMode);
  let cachedToken: string | null = null;
  const ensureToken = async (): Promise<string> => {
    if (cachedToken) return cachedToken;
    cachedToken = await decryptSecret(
      ctx.accessTokenEncrypted,
      config.tokenEncryptionKey,
    );
    return cachedToken;
  };

  // 1. Prefer post-specific (or already-bound next_media) rules matching event.mediaId
  const commentRules = ctx.rules.filter((r) => r.triggerType === 'comment');
  const specificMatch = commentRules.find(
    (r) =>
      r.mediaId === event.mediaId &&
      matchesRuleText(event.text, r.matchType, r.keywords),
  );

  // 2. Check armed "Next post or Reel" rules if mediaId was published after rule creation
  let nextMatch: CachedAccountContext['rules'][number] | undefined;
  if (!specificMatch && event.mediaId) {
    const nextCandidates = commentRules.filter(
      (r) =>
        r.targetScope === 'next_media' &&
        r.mediaId === null &&
        matchesRuleText(event.text, r.matchType, r.keywords),
    );
    if (nextCandidates.length > 0) {
      const mediaCacheKey = `media_meta:${event.mediaId}`;
      let mediaMeta = await adapters.cacheGet<{
        timestampMs: number | null;
        thumbnailUrl: string | null;
        caption: string | null;
      }>(mediaCacheKey);

      if (!mediaMeta) {
        try {
          const decrypted = await ensureToken();
          const details = await fetchMediaDetails(
            event.mediaId,
            decrypted,
            config.metaGraphVersion,
            graphBaseUrl,
          );
          const parsedTs = details?.timestamp ? Date.parse(details.timestamp) : NaN;
          mediaMeta = {
            timestampMs: Number.isFinite(parsedTs) ? parsedTs : null,
            thumbnailUrl: details?.thumbnail_url ?? details?.media_url ?? null,
            caption: details?.caption ? details.caption.slice(0, 180) : null,
          };
          await adapters.cacheSet(mediaCacheKey, mediaMeta, 300);
        } catch (err) {
          if (err instanceof MetaApiError && err.isTokenInvalid) {
            await handleMetaFailure(db, adapters, ctx, err);
            return;
          }
          console.warn(
            `[automation] Failed to verify media timestamp for next_media (${event.mediaId}):`,
            err,
          );
          mediaMeta = { timestampMs: null, thumbnailUrl: null, caption: null };
        }
      }

      if (mediaMeta.timestampMs !== null) {
        for (const candidate of nextCandidates) {
          if (mediaMeta.timestampMs < candidate.createdAt - 10_000) continue;
          const claimedRows = await db
            .update(automationRules)
            .set({
              mediaId: event.mediaId,
              mediaThumbnailUrl: mediaMeta.thumbnailUrl,
              mediaCaptionPreview: mediaMeta.caption,
              updatedAt: Date.now(),
            })
            .where(
              and(
                eq(automationRules.id, candidate.id),
                eq(automationRules.targetScope, 'next_media'),
                isNull(automationRules.mediaId),
              ),
            )
            .returning({ id: automationRules.id });

          if (claimedRows.length === 1) {
            candidate.mediaId = event.mediaId;
            await invalidateAccountCache(adapters, ctx.igUserId);
            nextMatch = candidate;
            break;
          }
          // Lost claim race against another upload — invalidate stale context cache
          await invalidateAccountCache(adapters, ctx.igUserId);
        }
      }
    }
  }

  // 3. Fallback to global ("Every post, Story & Reel" / legacy global) rules
  const globalMatch =
    PLAN_POLICIES[ctx.plan].allowGlobalRule
      ? commentRules.find(
          (r) =>
            r.targetScope === 'all_media' &&
            r.mediaId === null &&
            matchesRuleText(event.text, r.matchType, r.keywords),
        )
      : undefined;

  const rule = specificMatch ?? nextMatch ?? globalMatch;
  // Drop non-matching comments immediately without DB writes
  if (!rule) return;

  // Decrypt before claiming dedup: a corrupt token/key must not burn the
  // idempotency key (the event would be lost with no retry possible).
  let token: string;
  try {
    token = await ensureToken();
  } catch (err) {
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
    return;
  }

  const commentKey = `meta:comment:${event.commentId}`;
  const claimed = await claimIdempotencyKey(db, commentKey);
  if (!claimed) return;

  // Atomic quota reservation (released if delivery ultimately fails).
  const quotaReserved = await reserveMonthlyDmQuota(db, ctx.userId, ctx.plan);
  if (!quotaReserved) {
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

  // Guard hourly private reply cap (700/hr safe buffer below Meta's 750/hr).
  // On excess: release quota + dedup claim so the delayed retry can deliver.
  const dmHourlyCount = await adapters.incrementCounter(
    `dm_hr:${ctx.igUserId}`,
    3600,
  );
  if (dmHourlyCount > META_PRIVATE_REPLY_HOURLY_SAFE_LIMIT) {
    await releaseMonthlyDmQuota(db, ctx.userId);
    await releaseIdempotencyKey(db, commentKey);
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
      await releaseMonthlyDmQuota(db, ctx.userId);
      await releaseIdempotencyKey(db, commentKey);
      await adapters.enqueue({
        type: 'PROCESS_COMMENT',
        payload: event as unknown as Record<string, unknown>,
        delayMs: 120_000,
      });
      return;
    }
    await releaseMonthlyDmQuota(db, ctx.userId);
    const errorDetail = await handleMetaFailure(db, adapters, ctx, err);
    await logActivity(db, {
      userId: ctx.userId,
      igAccountId: ctx.igAccountId,
      ruleId: rule.id,
      eventType: 'error',
      commenterUsername: event.commenterUsername,
      triggerText: event.text,
      status: 'failed',
      errorDetail,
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

  const ctx = await getAccountContext(db, adapters, event.igUserId);
  if (!ctx) return;

  const rule = ctx.rules.find((r) => r.id === ruleId);
  if (!rule) return;

  if (!PLAN_POLICIES[ctx.plan].allowFollowGate) return;

  let token: string;
  try {
    token = await decryptSecret(
      ctx.accessTokenEncrypted,
      config.tokenEncryptionKey,
    );
  } catch (err) {
    const errorDetail = await handleMetaFailure(db, adapters, ctx, err);
    await logActivity(db, {
      userId: ctx.userId,
      igAccountId: ctx.igAccountId,
      ruleId: rule.id,
      eventType: 'error',
      status: 'failed',
      errorDetail,
    });
    return;
  }

  const postbackKey = `meta:postback:${event.mid}`;
  const claimed = await claimIdempotencyKey(db, postbackKey);
  if (!claimed) return;

  const graphBaseUrl = resolveGraphBaseUrl(config, ctx.tokenMode);

  try {
    const profile = await checkUserFollowsCreator(
      event.senderIgsid,
      token,
      config.metaGraphVersion,
      graphBaseUrl,
    );

    if (profile.isFollowing) {
      const dmHourlyCount = await adapters.incrementCounter(
        `dm_hr:${ctx.igUserId}`,
        3600,
      );
      if (dmHourlyCount > META_PRIVATE_REPLY_HOURLY_SAFE_LIMIT) {
        await releaseIdempotencyKey(db, postbackKey);
        await adapters.enqueue({
          type: 'PROCESS_POSTBACK',
          payload: event as unknown as Record<string, unknown>,
          delayMs: 120_000,
        });
        return;
      }

      // One reward DM per sender+rule, however many times they tap.
      const unlockKey = `meta:followgate:${rule.id}:${event.senderIgsid}`;
      const firstUnlock = await claimIdempotencyKey(db, unlockKey);
      if (!firstUnlock) return;

      const quotaReserved = await reserveMonthlyDmQuota(
        db,
        ctx.userId,
        ctx.plan,
      );
      if (!quotaReserved) {
        await releaseIdempotencyKey(db, unlockKey);
        await logActivity(db, {
          userId: ctx.userId,
          igAccountId: ctx.igAccountId,
          ruleId: rule.id,
          eventType: 'follow_gate_pass',
          commenterUsername: profile.username,
          status: 'skipped_quota',
          errorDetail: 'Monthly DM quota reached',
        });
        return;
      }

      try {
        const dmPayload = buildDmMessagePayload(rule.dmText, rule.dmButtons);
        await sendDirectMessage(
          ctx.igUserId,
          event.senderIgsid,
          dmPayload,
          token,
          config.metaGraphVersion,
          graphBaseUrl,
        );
      } catch (sendErr) {
        await releaseMonthlyDmQuota(db, ctx.userId);
        await releaseIdempotencyKey(db, unlockKey);
        throw sendErr;
      }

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
      const dmHourlyCount = await adapters.incrementCounter(
        `dm_hr:${ctx.igUserId}`,
        3600,
      );
      if (dmHourlyCount > META_PRIVATE_REPLY_HOURLY_SAFE_LIMIT) return;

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
    if (err instanceof MetaApiError && err.isRateLimited) {
      await releaseIdempotencyKey(db, postbackKey);
      await adapters.enqueue({
        type: 'PROCESS_POSTBACK',
        payload: event as unknown as Record<string, unknown>,
        delayMs: 120_000,
      });
      return;
    }
    const errorDetail = await handleMetaFailure(db, adapters, ctx, err);
    await logActivity(db, {
      userId: ctx.userId,
      igAccountId: ctx.igAccountId,
      ruleId: rule.id,
      eventType: 'error',
      status: 'failed',
      errorDetail,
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

  const rule = event.isStoryReply
    ? (ctx.rules.find(
        (r) =>
          r.triggerType === 'story_reply' &&
          matchesRuleText(event.text, r.matchType, r.keywords),
      ) ??
      (PLAN_POLICIES[ctx.plan].allowGlobalRule
        ? ctx.rules.find(
            (r) =>
              r.triggerType === 'comment' &&
              r.targetScope === 'all_media' &&
              r.includeStories &&
              matchesRuleText(event.text, r.matchType, r.keywords),
          )
        : undefined))
    : ctx.rules.find(
        (r) =>
          r.triggerType === 'dm_keyword' &&
          matchesRuleText(event.text, r.matchType, r.keywords),
      );
  if (!rule) return;

  let token: string;
  try {
    token = await decryptSecret(
      ctx.accessTokenEncrypted,
      config.tokenEncryptionKey,
    );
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
    return;
  }

  const msgKey = `meta:msg:${event.mid}`;
  const claimed = await claimIdempotencyKey(db, msgKey);
  if (!claimed) return;

  const quotaReserved = await reserveMonthlyDmQuota(db, ctx.userId, ctx.plan);
  if (!quotaReserved) {
    await logActivity(db, {
      userId: ctx.userId,
      igAccountId: ctx.igAccountId,
      ruleId: rule.id,
      eventType: event.isStoryReply ? 'story_dm' : 'dm_keyword',
      triggerText: event.text,
      status: 'skipped_quota',
      errorDetail: 'Monthly DM quota reached',
    });
    return;
  }

  const graphBaseUrl = resolveGraphBaseUrl(config, ctx.tokenMode);
  const footer = PLAN_POLICIES[ctx.plan].dmBrandingFooter;
  const jobType = event.isStoryReply ? 'PROCESS_STORY_EVENT' : 'PROCESS_DM_KEYWORD';

  const releaseReservation = async (): Promise<void> => {
    await releaseMonthlyDmQuota(db, ctx.userId);
    await releaseIdempotencyKey(db, msgKey);
  };

  const dmHourlyCount = await adapters.incrementCounter(
    `dm_hr:${ctx.igUserId}`,
    3600,
  );
  if (dmHourlyCount > META_PRIVATE_REPLY_HOURLY_SAFE_LIMIT) {
    await releaseReservation();
    await adapters.enqueue({
      type: jobType,
      payload: event as unknown as Record<string, unknown>,
      delayMs: 120_000,
    });
    return;
  }

  try {
    if (rule.requireFollowGate && PLAN_POLICIES[ctx.plan].allowFollowGate) {
      const profile = await checkUserFollowsCreator(
        event.senderIgsid,
        token,
        config.metaGraphVersion,
        graphBaseUrl,
      );

      if (profile.isFollowing) {
        await sendDirectMessage(
          ctx.igUserId,
          event.senderIgsid,
          buildDmMessagePayload(`${rule.dmText}${footer}`, rule.dmButtons),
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
          triggerText: event.text,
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
                text: rule.followGatePrompt,
                buttons: [
                  {
                    type: 'postback',
                    title: 'Verify & Unlock',
                    payload: `FOLLOW_GATE:${rule.id}:${event.mid}`,
                  },
                ],
              },
            },
          },
          token,
          config.metaGraphVersion,
          graphBaseUrl,
        );
        await recordAnalyticsRollup(db, {
          userId: ctx.userId,
          igAccountId: ctx.igAccountId,
          ruleId: rule.id,
          dmsSent: 1,
          followGatePrompts: 1,
        });
        await logActivity(db, {
          userId: ctx.userId,
          igAccountId: ctx.igAccountId,
          ruleId: rule.id,
          eventType: event.isStoryReply ? 'story_dm' : 'dm_keyword',
          triggerText: event.text,
          status: 'waiting_follow',
        });
      }
    } else {
      await sendDirectMessage(
        ctx.igUserId,
        event.senderIgsid,
        buildDmMessagePayload(`${rule.dmText}${footer}`, rule.dmButtons),
        token,
        config.metaGraphVersion,
        graphBaseUrl,
      );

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
    }
  } catch (err) {
    if (err instanceof MetaApiError && err.isRateLimited) {
      await releaseReservation();
      await adapters.enqueue({
        type: jobType,
        payload: event as unknown as Record<string, unknown>,
        delayMs: 120_000,
      });
      return;
    }
    await releaseMonthlyDmQuota(db, ctx.userId);
    const errorDetail = await handleMetaFailure(db, adapters, ctx, err);
    await logActivity(db, {
      userId: ctx.userId,
      igAccountId: ctx.igAccountId,
      ruleId: rule.id,
      eventType: 'error',
      triggerText: event.text,
      status: 'failed',
      errorDetail,
    });
  }
}
