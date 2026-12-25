import { eq, and, or, isNull, inArray, desc, ne } from 'drizzle-orm';
import type { RuntimeAdapters } from '../adapters/types.js';
import type { AppDb } from '../db/index.js';
import {
  automationRules,
  igAccounts,
  scheduledPosts,
} from '../db/schema.js';
import { safeJsonParse } from '../lib/db-errors.js';
import { invalidateAccountCache } from './automation.js';

const UPLOAD_KEY_REGEX = /^uploads\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9._-]+$/;
const IMAGE_EXT_REGEX = /\.(jpg|jpeg|png|webp)$/i;
const VIDEO_EXT_REGEX = /\.(mp4|mov)$/i;

export interface LinkedRuleSummary {
  id: string;
  name: string;
  isEnabled: boolean;
}

export interface SerializedScheduledPostSummary {
  id: string;
  mediaType: 'IMAGE' | 'REELS' | 'CAROUSEL';
  mediaUrls: string[];
  hasMedia: boolean;
  slideCount: number;
  caption: string;
  scheduledAt: number;
  status: 'draft' | 'scheduled' | 'publishing' | 'published' | 'failed';
  igMediaId: string | null;
  errorMessage: string | null;
}

export function parseR2Keys(json: string): string[] {
  const parsed = safeJsonParse<unknown>(json, [], 'scheduled_posts.r2_keys_json');
  return Array.isArray(parsed)
    ? parsed.filter((k): k is string => typeof k === 'string')
    : [];
}

export function isValidUserUploadKey(key: string, userId: string): boolean {
  const expectedPrefix = `uploads/${userId}/`;
  return (
    Boolean(key) &&
    key.startsWith(expectedPrefix) &&
    !key.includes('..') &&
    UPLOAD_KEY_REGEX.test(key)
  );
}

export function validateKeysMatchMediaType(
  mediaType: 'IMAGE' | 'REELS' | 'CAROUSEL',
  r2Keys: string[],
): string | null {
  if (r2Keys.length === 0) {
    return 'Upload a media file before scheduling this post.';
  }
  if (new Set(r2Keys).size !== r2Keys.length) {
    return 'Duplicate media slides are not allowed.';
  }
  if (mediaType === 'IMAGE') {
    if (r2Keys.length !== 1) {
      return 'Image/Reel posts take exactly one media file';
    }
    if (!IMAGE_EXT_REGEX.test(r2Keys[0]!)) {
      return 'Feed image posts require a JPG, PNG, or WebP file.';
    }
    return null;
  }
  if (mediaType === 'REELS') {
    if (r2Keys.length !== 1) {
      return 'Image/Reel posts take exactly one media file';
    }
    if (!VIDEO_EXT_REGEX.test(r2Keys[0]!)) {
      return 'Instagram Reels require an MP4 or MOV video file.';
    }
    return null;
  }
  if (r2Keys.length < 2) {
    return 'Carousel posts need at least two media files';
  }
  if (r2Keys.length > 10) {
    return 'Carousel posts support up to 10 media files.';
  }
  if (
    !r2Keys.every((k) => IMAGE_EXT_REGEX.test(k) || VIDEO_EXT_REGEX.test(k))
  ) {
    return 'Carousel items must be JPG, PNG, WebP, MP4, or MOV files.';
  }
  return null;
}

export function buildPublicMediaUrls(
  r2Keys: string[],
  status: string,
  r2PublicBaseUrl?: string,
): string[] {
  const cleanBase = r2PublicBaseUrl?.trim().replace(/\/$/, '') ?? '';
  const hasSafeBase =
    cleanBase.startsWith('https://') || cleanBase.startsWith('http://');
  if (!hasSafeBase || status === 'published') return [];
  return r2Keys
    .filter((k) => k.startsWith('uploads/') && !k.includes('..'))
    .map((k) => `${cleanBase}/${k}`);
}

export function serializeScheduledPostSummary(
  p: typeof scheduledPosts.$inferSelect,
  r2PublicBaseUrl?: string,
): SerializedScheduledPostSummary {
  const r2Keys = parseR2Keys(p.r2KeysJson);
  return {
    id: p.id,
    mediaType: p.mediaType,
    mediaUrls: buildPublicMediaUrls(r2Keys, p.status, r2PublicBaseUrl),
    hasMedia: r2Keys.length > 0,
    slideCount: r2Keys.length,
    caption: p.caption,
    scheduledAt: p.scheduledAt,
    status: p.status,
    igMediaId: p.igMediaId,
    errorMessage: p.errorMessage,
  };
}

export async function invalidateRuleAccountCache(
  db: AppDb,
  adapters: RuntimeAdapters,
  igAccountId: string,
): Promise<void> {
  const [acct] = await db
    .select({
      igUserId: igAccounts.igUserId,
      igAppScopedId: igAccounts.igAppScopedId,
    })
    .from(igAccounts)
    .where(eq(igAccounts.id, igAccountId))
    .limit(1);
  if (acct) {
    await invalidateAccountCache(adapters, acct.igUserId, acct.igAppScopedId);
  }
}

/**
 * Post-write race guard for linking an automation rule to a scheduled post.
 * If the scheduler worker finished publishing the post between our initial
 * read and our rule insert/update, bind `mediaId` immediately here.
 */
export async function reconcileRuleWithPublishedPost(
  db: AppDb,
  adapters: RuntimeAdapters,
  params: {
    ruleId: string;
    scheduledPostId: string;
    igUserId: string;
    igAppScopedId?: string | null;
  },
): Promise<void> {
  const [post] = await db
    .select({
      status: scheduledPosts.status,
      igMediaId: scheduledPosts.igMediaId,
      caption: scheduledPosts.caption,
    })
    .from(scheduledPosts)
    .where(eq(scheduledPosts.id, params.scheduledPostId))
    .limit(1);
  if (!post || post.status !== 'published' || !post.igMediaId) return;

  const updated = await db
    .update(automationRules)
    .set({
      mediaId: post.igMediaId,
      mediaCaptionPreview: post.caption ? post.caption.slice(0, 180) : null,
      updatedAt: Date.now(),
    })
    .where(
      and(
        eq(automationRules.id, params.ruleId),
        eq(automationRules.scheduledPostId, params.scheduledPostId),
        isNull(automationRules.mediaId),
      ),
    )
    .returning({ id: automationRules.id });

  if (updated.length > 0) {
    await invalidateAccountCache(adapters, params.igUserId, params.igAppScopedId);
  }
}

/**
 * Keep `scheduled_posts.auto_attach_rule_id` accurate after a rule is unlinked
 * from a post or deleted. If another rule still targets the post, promote it;
 * otherwise clear the column to null.
 */
export async function syncPostAutoAttachPointerAfterRuleChange(
  db: AppDb,
  userId: string,
  oldPostId: string | null,
  removedRuleId: string,
): Promise<void> {
  const candidates = oldPostId
    ? await db
        .select({ id: scheduledPosts.id, autoAttachRuleId: scheduledPosts.autoAttachRuleId })
        .from(scheduledPosts)
        .where(
          and(
            eq(scheduledPosts.userId, userId),
            or(
              eq(scheduledPosts.id, oldPostId),
              eq(scheduledPosts.autoAttachRuleId, removedRuleId),
            ),
          ),
        )
    : await db
        .select({ id: scheduledPosts.id, autoAttachRuleId: scheduledPosts.autoAttachRuleId })
        .from(scheduledPosts)
        .where(
          and(
            eq(scheduledPosts.userId, userId),
            eq(scheduledPosts.autoAttachRuleId, removedRuleId),
          ),
        );

  for (const post of candidates) {
    if (post.autoAttachRuleId !== removedRuleId) continue;
    const [replacement] = await db
      .select({ id: automationRules.id })
      .from(automationRules)
      .where(
        and(
          eq(automationRules.userId, userId),
          eq(automationRules.scheduledPostId, post.id),
          eq(automationRules.triggerType, 'comment'),
          ne(automationRules.id, removedRuleId),
        ),
      )
      .orderBy(desc(automationRules.createdAt))
      .limit(1);

    await db
      .update(scheduledPosts)
      .set({
        autoAttachRuleId: replacement?.id ?? null,
        updatedAt: Date.now(),
      })
      .where(
        and(
          eq(scheduledPosts.id, post.id),
          eq(scheduledPosts.autoAttachRuleId, removedRuleId),
        ),
      );
  }
}

/**
 * Sync `automation_rules.scheduled_post_id` when a scheduled post sets or
 * changes its `auto_attach_rule_id` from the Scheduler UI.
 */
export async function syncRuleLinkFromPostAutoAttach(
  db: AppDb,
  params: {
    postId: string;
    userId: string;
    igAccountId: string;
    caption: string;
    oldRuleId: string | null;
    newRuleId: string | null;
  },
): Promise<void> {
  const now = Date.now();
  const captionPreview = params.caption ? params.caption.slice(0, 180) : null;

  if (params.oldRuleId && params.oldRuleId !== params.newRuleId) {
    await db
      .update(automationRules)
      .set({
        scheduledPostId: null,
        mediaCaptionPreview: null,
        mediaThumbnailUrl: null,
        isEnabled: 0,
        updatedAt: now,
      })
      .where(
        and(
          eq(automationRules.id, params.oldRuleId),
          eq(automationRules.userId, params.userId),
          eq(automationRules.scheduledPostId, params.postId),
          isNull(automationRules.mediaId),
        ),
      );
  }

  if (params.newRuleId) {
    const [rule] = await db
      .select({
        id: automationRules.id,
        scheduledPostId: automationRules.scheduledPostId,
      })
      .from(automationRules)
      .where(
        and(
          eq(automationRules.id, params.newRuleId),
          eq(automationRules.userId, params.userId),
          eq(automationRules.igAccountId, params.igAccountId),
          eq(automationRules.triggerType, 'comment'),
        ),
      )
      .limit(1);

    if (rule) {
      if (rule.scheduledPostId && rule.scheduledPostId !== params.postId) {
        await syncPostAutoAttachPointerAfterRuleChange(
          db,
          params.userId,
          rule.scheduledPostId,
          rule.id,
        );
      } else {
        // Also clear any legacy pointer from another scheduled post
        const otherLegacy = await db
          .select({ id: scheduledPosts.id })
          .from(scheduledPosts)
          .where(
            and(
              eq(scheduledPosts.userId, params.userId),
              eq(scheduledPosts.autoAttachRuleId, rule.id),
              ne(scheduledPosts.id, params.postId),
            ),
          );
        for (const other of otherLegacy) {
          await syncPostAutoAttachPointerAfterRuleChange(
            db,
            params.userId,
            other.id,
            rule.id,
          );
        }
      }

      await db
        .update(automationRules)
        .set({
          targetScope: 'specific_media',
          scheduledPostId: params.postId,
          mediaId: null,
          mediaThumbnailUrl: null,
          mediaCaptionPreview: captionPreview,
          updatedAt: now,
        })
        .where(
          and(
            eq(automationRules.id, rule.id),
            eq(automationRules.userId, params.userId),
            eq(automationRules.igAccountId, params.igAccountId),
          ),
        );
    }
  }
}

/**
 * Cleanly detach rules when a scheduled post is deleted.
 * - Unpublished post: rules waiting on it (`mediaId IS NULL`) are detached and
 *   paused so no enabled rule is left without a target.
 * - Published post history row: only clear `scheduledPostId`; live rules keep
 *   running against their published `mediaId`.
 */
export async function detachRulesForDeletedPost(
  db: AppDb,
  post: Pick<typeof scheduledPosts.$inferSelect, 'id' | 'userId' | 'status' | 'autoAttachRuleId'>,
): Promise<number> {
  const now = Date.now();
  if (post.status === 'published') {
    await db
      .update(automationRules)
      .set({ scheduledPostId: null, updatedAt: now })
      .where(
        and(
          eq(automationRules.userId, post.userId),
          eq(automationRules.scheduledPostId, post.id),
        ),
      );
    return 0;
  }

  const detached = await db
    .update(automationRules)
    .set({
      scheduledPostId: null,
      mediaCaptionPreview: null,
      mediaThumbnailUrl: null,
      isEnabled: 0,
      updatedAt: now,
    })
    .where(
      and(
        eq(automationRules.userId, post.userId),
        eq(automationRules.scheduledPostId, post.id),
        isNull(automationRules.mediaId),
      ),
    )
    .returning({ id: automationRules.id });

  // Also clear scheduledPostId on any rule that somehow already got mediaId
  await db
    .update(automationRules)
    .set({ scheduledPostId: null, updatedAt: now })
    .where(
      and(
        eq(automationRules.userId, post.userId),
        eq(automationRules.scheduledPostId, post.id),
      ),
    );

  return detached.length;
}

export async function findUnreferencedR2Keys(
  db: AppDb,
  userId: string,
  candidateKeys: string[],
  excludePostId?: string,
): Promise<string[]> {
  if (candidateKeys.length === 0) return [];
  const rows = excludePostId
    ? await db
        .select({ r2KeysJson: scheduledPosts.r2KeysJson })
        .from(scheduledPosts)
        .where(
          and(
            eq(scheduledPosts.userId, userId),
            ne(scheduledPosts.id, excludePostId),
          ),
        )
    : await db
        .select({ r2KeysJson: scheduledPosts.r2KeysJson })
        .from(scheduledPosts)
        .where(eq(scheduledPosts.userId, userId));

  const referenced = new Set<string>();
  for (const row of rows) {
    for (const key of parseR2Keys(row.r2KeysJson)) {
      referenced.add(key);
    }
  }
  return candidateKeys.filter((k) => !referenced.has(k));
}

export async function loadLinkedRulesByPostIds(
  db: AppDb,
  userId: string,
  posts: Array<Pick<typeof scheduledPosts.$inferSelect, 'id' | 'autoAttachRuleId'>>,
): Promise<Map<string, LinkedRuleSummary[]>> {
  const map = new Map<string, LinkedRuleSummary[]>();
  if (posts.length === 0) return map;

  const postIds = posts.map((p) => p.id);
  const legacyRuleIds = Array.from(
    new Set(
      posts
        .map((p) => p.autoAttachRuleId)
        .filter((id): id is string => Boolean(id)),
    ),
  );

  const CHUNK_SIZE = 80;
  const linkedByCol: Array<{
    id: string;
    name: string;
    isEnabled: number;
    scheduledPostId: string | null;
  }> = [];
  for (let i = 0; i < postIds.length; i += CHUNK_SIZE) {
    const chunk = postIds.slice(i, i + CHUNK_SIZE);
    const rows = await db
      .select({
        id: automationRules.id,
        name: automationRules.name,
        isEnabled: automationRules.isEnabled,
        scheduledPostId: automationRules.scheduledPostId,
      })
      .from(automationRules)
      .where(
        and(
          eq(automationRules.userId, userId),
          inArray(automationRules.scheduledPostId, chunk),
        ),
      );
    linkedByCol.push(...rows);
  }

  const legacyRules: Array<{
    id: string;
    name: string;
    isEnabled: number;
    scheduledPostId: string | null;
  }> = [];
  for (let i = 0; i < legacyRuleIds.length; i += CHUNK_SIZE) {
    const chunk = legacyRuleIds.slice(i, i + CHUNK_SIZE);
    const rows = await db
      .select({
        id: automationRules.id,
        name: automationRules.name,
        isEnabled: automationRules.isEnabled,
        scheduledPostId: automationRules.scheduledPostId,
      })
      .from(automationRules)
      .where(
        and(
          eq(automationRules.userId, userId),
          inArray(automationRules.id, chunk),
        ),
      );
    legacyRules.push(...rows);
  }

  const seenByPost = new Map<string, Set<string>>();
  const pushRule = (postId: string, rule: LinkedRuleSummary) => {
    let seen = seenByPost.get(postId);
    if (!seen) {
      seen = new Set<string>();
      seenByPost.set(postId, seen);
    }
    if (seen.has(rule.id)) return;
    seen.add(rule.id);
    const list = map.get(postId) ?? [];
    list.push(rule);
    map.set(postId, list);
  };

  for (const r of linkedByCol) {
    if (!r.scheduledPostId) continue;
    pushRule(r.scheduledPostId, {
      id: r.id,
      name: r.name,
      isEnabled: r.isEnabled === 1,
    });
  }

  const legacyById = new Map(legacyRules.map((r) => [r.id, r]));
  for (const p of posts) {
    if (!p.autoAttachRuleId) continue;
    const legacy = legacyById.get(p.autoAttachRuleId);
    if (!legacy) continue;
    // Only include legacy pointer if rule wasn't moved to another scheduled post
    if (legacy.scheduledPostId && legacy.scheduledPostId !== p.id) continue;
    pushRule(p.id, {
      id: legacy.id,
      name: legacy.name,
      isEnabled: legacy.isEnabled === 1,
    });
  }

  return map;
}
