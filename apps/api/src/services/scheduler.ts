import { eq, and, lt, lte, isNull } from 'drizzle-orm';
import type { AppConfig, RuntimeAdapters } from '../adapters/types.js';
import type { AppDb } from '../db/index.js';
import { automationRules, igAccounts, scheduledPosts } from '../db/schema.js';
import { decryptSecret } from '../lib/crypto.js';
import { safeJsonParse } from '../lib/db-errors.js';
import { deleteR2Objects } from '../lib/r2.js';
import {
  createMediaContainer,
  getContainerStatus,
  MetaApiError,
  publishMediaContainer,
  resolveGraphBaseUrl,
} from './meta-graph.js';
import { invalidateAccountCache } from './automation.js';

const STALE_PUBLISHING_MS = 10 * 60_000;
const CONTAINER_RECHECK_DELAY_MS = 60_000;
const TICK_MAX_POSTS = 5;
const TICK_TIME_BUDGET_MS = 20_000;
export const MAX_CONTAINER_WAIT_MS = 45 * 60_000;

async function bindRulesForPublishedPost(
  db: AppDb,
  adapters: RuntimeAdapters,
  post: {
    id: string;
    userId: string;
    igAccountId: string;
    caption: string;
    autoAttachRuleId: string | null;
  },
  igMediaId: string,
  acct: { igUserId: string; igAppScopedId: string | null },
): Promise<void> {
  const attachNow = Date.now();
  const captionPreview = post.caption ? post.caption.slice(0, 180) : null;

  // Bind ALL comment rules explicitly linked to this scheduled post
  await db
    .update(automationRules)
    .set({
      mediaId: igMediaId,
      mediaCaptionPreview: captionPreview,
      updatedAt: attachNow,
    })
    .where(
      and(
        eq(automationRules.scheduledPostId, post.id),
        eq(automationRules.userId, post.userId),
        eq(automationRules.igAccountId, post.igAccountId),
        eq(automationRules.triggerType, 'comment'),
        isNull(automationRules.mediaId),
      ),
    );

  // Legacy fallback: bind autoAttachRuleId only when not moved elsewhere
  if (post.autoAttachRuleId) {
    await db
      .update(automationRules)
      .set({
        mediaId: igMediaId,
        scheduledPostId: post.id,
        mediaCaptionPreview: captionPreview,
        updatedAt: attachNow,
      })
      .where(
        and(
          eq(automationRules.id, post.autoAttachRuleId),
          eq(automationRules.userId, post.userId),
          eq(automationRules.igAccountId, post.igAccountId),
          eq(automationRules.triggerType, 'comment'),
          isNull(automationRules.scheduledPostId),
          isNull(automationRules.mediaId),
        ),
      );
  }

  // Also bind any armed "Next post or Reel" rules waiting for the next upload
  await db
    .update(automationRules)
    .set({
      mediaId: igMediaId,
      mediaCaptionPreview: captionPreview,
      updatedAt: attachNow,
    })
    .where(
      and(
        eq(automationRules.igAccountId, post.igAccountId),
        eq(automationRules.userId, post.userId),
        eq(automationRules.targetScope, 'next_media'),
        eq(automationRules.isEnabled, 1),
        isNull(automationRules.mediaId),
        lte(automationRules.createdAt, attachNow),
      ),
    );

  await invalidateAccountCache(adapters, acct.igUserId, acct.igAppScopedId);
}

async function rescheduleOrTimeoutPending(
  db: AppDb,
  postId: string,
  containerCreatedAt: number | null,
): Promise<'failed' | 'rescheduled'> {
  const failureNow = Date.now();
  const waitExceeded =
    containerCreatedAt !== null &&
    failureNow - containerCreatedAt >= MAX_CONTAINER_WAIT_MS;
  if (waitExceeded) {
    await db
      .update(scheduledPosts)
      .set({
        status: 'failed',
        metaCreationId: null,
        metaChildIdsJson: null,
        containerCreatedAt: null,
        updatedAt: failureNow,
        errorMessage:
          'Instagram media processing timed out after 45 minutes. Edit and reschedule to retry.',
      })
      .where(eq(scheduledPosts.id, postId));
    return 'failed';
  }
  await db
    .update(scheduledPosts)
    .set({
      status: 'scheduled',
      scheduledAt: failureNow + CONTAINER_RECHECK_DELAY_MS,
      updatedAt: failureNow,
      errorMessage: 'Waiting for Instagram to finish processing',
    })
    .where(eq(scheduledPosts.id, postId));
  return 'rescheduled';
}

async function checkContainerOnce(
  creationId: string,
  token: string,
  config: AppConfig,
  graphBaseUrl: string,
  label = 'Meta media',
): Promise<'READY' | 'PENDING'> {
  const statusRes = await getContainerStatus(
    creationId,
    token,
    config.metaGraphVersion,
    graphBaseUrl,
  );
  if (statusRes.status_code === 'FINISHED') return 'READY';
  if (statusRes.status_code === 'EXPIRED') {
    throw new MetaApiError(
      400,
      9007,
      `${label} container expired before publishing`,
      2207008,
    );
  }
  if (statusRes.status_code === 'ERROR') {
    throw new Error(
      `${label} processing failed: ${statusRes.status ?? 'ERROR'}`,
    );
  }
  return 'PENDING';
}

interface CarouselChildEntry {
  key: string;
  id: string;
}

function parseCarouselChildIds(json: string | null | undefined): Map<string, string> {
  const map = new Map<string, string>();
  if (!json) return map;
  const parsed = safeJsonParse<unknown>(
    json,
    [],
    'scheduled_posts.meta_child_ids_json',
  );
  if (!Array.isArray(parsed)) return map;
  for (const item of parsed) {
    if (
      item &&
      typeof item === 'object' &&
      typeof (item as CarouselChildEntry).key === 'string' &&
      typeof (item as CarouselChildEntry).id === 'string' &&
      (item as CarouselChildEntry).id.length > 0
    ) {
      map.set((item as CarouselChildEntry).key, (item as CarouselChildEntry).id);
    }
  }
  return map;
}

function serializeCarouselChildIds(
  r2Keys: string[],
  childMap: Map<string, string>,
): string {
  const entries: CarouselChildEntry[] = [];
  for (const key of r2Keys) {
    const id = childMap.get(key);
    if (id) entries.push({ key, id });
  }
  return JSON.stringify(entries);
}

export async function runDueScheduledPosts(
  db: AppDb,
  config: AppConfig,
  adapters: RuntimeAdapters,
): Promise<{ published: number; failed: number }> {
  const now = Date.now();
  let published = 0;
  let failed = 0;

  const parseKeys = (json: string): string[] => {
    const parsed = safeJsonParse<unknown>(json, [], 'scheduled_posts.r2_keys_json');
    return Array.isArray(parsed)
      ? parsed.filter((k): k is string => typeof k === 'string')
      : [];
  };

  // Reaper: rows stuck in `publishing` (deploy/eviction mid-flight) would
  // otherwise never be retried. A row that already reached Meta is marked
  // published; others return to the queue (keeping any container id so
  // processing resumes instead of restarting).
  const stale = await db
    .select()
    .from(scheduledPosts)
    .where(
      and(
        eq(scheduledPosts.status, 'publishing'),
        lt(scheduledPosts.updatedAt, now - STALE_PUBLISHING_MS),
      ),
    )
    .limit(10);

  for (const stalePost of stale) {
    const keys = parseKeys(stalePost.r2KeysJson);
    if (stalePost.igMediaId) {
      await db
        .update(scheduledPosts)
        .set({
          status: 'published',
          metaChildIdsJson: null,
          containerCreatedAt: null,
          errorMessage: null,
          updatedAt: Date.now(),
        })
        .where(eq(scheduledPosts.id, stalePost.id));
      try {
        const [staleAcct] = await db
          .select({
            igUserId: igAccounts.igUserId,
            igAppScopedId: igAccounts.igAppScopedId,
          })
          .from(igAccounts)
          .where(eq(igAccounts.id, stalePost.igAccountId))
          .limit(1);
        if (staleAcct) {
          await bindRulesForPublishedPost(
            db,
            adapters,
            stalePost,
            stalePost.igMediaId,
            staleAcct,
          );
        }
      } catch (attachErr) {
        console.warn('Stale published post auto-attach failed:', attachErr);
      }
      await deleteR2Objects(config, keys).catch(() => {});
      published += 1;
      continue;
    }
    if (stalePost.retryCount >= 3) {
      await db
        .update(scheduledPosts)
        .set({
          status: 'failed',
          metaCreationId: null,
          metaChildIdsJson: null,
          containerCreatedAt: null,
          errorMessage: 'Publishing timed out',
          updatedAt: Date.now(),
        })
        .where(eq(scheduledPosts.id, stalePost.id));
      // Keep R2 media so the creator can edit and retry without re-uploading
      // (aged failed-post media is cleaned up in runDailyMaintenanceCron).
      failed += 1;
      continue;
    }
    await db
      .update(scheduledPosts)
      .set({ status: 'scheduled', scheduledAt: Date.now(), updatedAt: Date.now() })
      .where(eq(scheduledPosts.id, stalePost.id));
  }

  const tickStartedAt = Date.now();
  const duePosts = await db
    .select()
    .from(scheduledPosts)
    .where(
      and(
        eq(scheduledPosts.status, 'scheduled'),
        lte(scheduledPosts.scheduledAt, now),
      ),
    )
    .limit(TICK_MAX_POSTS);

  for (const post of duePosts) {
    if (Date.now() - tickStartedAt >= TICK_TIME_BUDGET_MS) {
      break;
    }
    // Atomically claim the post so concurrent cron ticks never double-publish
    const claimedRows = await db
      .update(scheduledPosts)
      .set({ status: 'publishing', updatedAt: Date.now() })
      .where(
        and(
          eq(scheduledPosts.id, post.id),
          eq(scheduledPosts.status, 'scheduled'),
        ),
      )
      .returning();

    const claimed = claimedRows[0];
    if (!claimed) continue;

    let r2Keys: string[] = [];
    let publishedMediaId: string | null = null;
    let containerCreatedAt: number | null = claimed.containerCreatedAt ?? null;
    let acctRef: {
      id: string;
      igUserId: string;
      igAppScopedId: string | null;
      username: string;
    } | null = null;

    const ensureContainerStartedAt = (): number => {
      if (containerCreatedAt === null) {
        containerCreatedAt = Date.now();
      }
      return containerCreatedAt;
    };

    try {
      r2Keys = parseKeys(claimed.r2KeysJson);

      const [acct] = await db
        .select()
        .from(igAccounts)
        .where(eq(igAccounts.id, claimed.igAccountId))
        .limit(1);

      if (!acct || acct.isActive !== 1) {
        throw new Error('Connected Instagram account is inactive');
      }
      acctRef = {
        id: acct.id,
        igUserId: acct.igUserId,
        igAppScopedId: acct.igAppScopedId,
        username: acct.username,
      };

      const token = await decryptSecret(
        acct.accessTokenEncrypted,
        config.tokenEncryptionKey,
      );
      const graphBaseUrl = resolveGraphBaseUrl(config, acct.tokenMode);
      const baseMediaUrl = config.r2PublicBaseUrl.replace(/\/$/, '');
      const urls = r2Keys.map((k) => `${baseMediaUrl}/${k}`);
      if (urls.length === 0) throw new Error('Scheduled post has no media');

      let creationId = claimed.metaCreationId ?? null;
      if (!creationId) {
        if (claimed.mediaType === 'IMAGE') {
          const res = await createMediaContainer(
            acct.igUserId,
            { image_url: urls[0], caption: claimed.caption },
            token,
            config.metaGraphVersion,
            graphBaseUrl,
          );
          creationId = res.id;
        } else if (claimed.mediaType === 'REELS') {
          const res = await createMediaContainer(
            acct.igUserId,
            { media_type: 'REELS', video_url: urls[0], caption: claimed.caption },
            token,
            config.metaGraphVersion,
            graphBaseUrl,
          );
          creationId = res.id;
        } else {
          // CAROUSEL: create/resume child containers, persist each immediately,
          // and run one non-blocking status check across all children per tick.
          if (r2Keys.length < 2) {
            throw new Error('Carousel posts need at least two media files');
          }
          const childMap = parseCarouselChildIds(claimed.metaChildIdsJson);
          const orderedChildren: Array<{
            key: string;
            id: string;
            slideNumber: number;
          }> = [];

          for (let i = 0; i < r2Keys.length; i++) {
            const key = r2Keys[i]!;
            const u = urls[i]!;
            let childId = childMap.get(key) ?? null;
            if (!childId) {
              const isVideo = /\.(mp4|mov)$/i.test(u);
              const child = await createMediaContainer(
                acct.igUserId,
                isVideo
                  ? { media_type: 'VIDEO', video_url: u, is_carousel_item: true }
                  : { image_url: u, is_carousel_item: true },
                token,
                config.metaGraphVersion,
                graphBaseUrl,
              );
              childId = child.id;
              childMap.set(key, childId);
              const startedAt = ensureContainerStartedAt();
              await db
                .update(scheduledPosts)
                .set({
                  metaChildIdsJson: serializeCarouselChildIds(r2Keys, childMap),
                  containerCreatedAt: startedAt,
                  updatedAt: Date.now(),
                })
                .where(eq(scheduledPosts.id, claimed.id));
            }
            orderedChildren.push({
              key,
              id: childId,
              slideNumber: i + 1,
            });
          }

          const checkResults = await Promise.allSettled(
            orderedChildren.map((child) =>
              checkContainerOnce(
                child.id,
                token,
                config,
                graphBaseUrl,
                `Slide ${child.slideNumber}`,
              ),
            ),
          );
          const rejected = checkResults.find(
            (r): r is PromiseRejectedResult => r.status === 'rejected',
          );
          if (rejected) {
            throw rejected.reason instanceof Error
              ? rejected.reason
              : new Error(String(rejected.reason));
          }
          const pendingSlides = orderedChildren
            .filter((_, idx) => {
              const res = checkResults[idx];
              return res?.status === 'fulfilled' && res.value === 'PENDING';
            })
            .map((c) => c.slideNumber);
          if (pendingSlides.length > 0) {
            const outcome = await rescheduleOrTimeoutPending(
              db,
              claimed.id,
              ensureContainerStartedAt(),
            );
            if (outcome === 'failed') failed += 1;
            continue;
          }

          const parent = await createMediaContainer(
            acct.igUserId,
            {
              media_type: 'CAROUSEL',
              children: orderedChildren.map((c) => c.id).join(','),
              caption: claimed.caption,
            },
            token,
            config.metaGraphVersion,
            graphBaseUrl,
          );
          creationId = parent.id;
        }

        // Persist immediately: a later timeout/eviction resumes this
        // container instead of recreating (and orphaning) it.
        const startedAt = ensureContainerStartedAt();
        await db
          .update(scheduledPosts)
          .set({
            metaCreationId: creationId,
            containerCreatedAt: startedAt,
            updatedAt: Date.now(),
          })
          .where(eq(scheduledPosts.id, claimed.id));
      } else if (containerCreatedAt === null) {
        // Legacy pre-migration row that already holds a metaCreationId.
        const startedAt = Date.now();
        containerCreatedAt = startedAt;
        await db
          .update(scheduledPosts)
          .set({ containerCreatedAt: startedAt, updatedAt: startedAt })
          .where(eq(scheduledPosts.id, claimed.id));
      }

      // Single non-blocking container readiness check per cron tick for ALL
      // media types (IMAGE, REELS, CAROUSEL). If Meta is still processing,
      // yield immediately and resume on the next 1-minute cron tick.
      const state = await checkContainerOnce(
        creationId,
        token,
        config,
        graphBaseUrl,
      );
      if (state === 'PENDING') {
        const outcome = await rescheduleOrTimeoutPending(
          db,
          claimed.id,
          containerCreatedAt,
        );
        if (outcome === 'failed') failed += 1;
        continue;
      }

      const pubRes = await publishMediaContainer(
        acct.igUserId,
        creationId,
        token,
        config.metaGraphVersion,
        graphBaseUrl,
      );
      publishedMediaId = pubRes.id;

      // Persist the publish result FIRST, isolated from later bookkeeping:
      // a failure below must never cause a re-publish of the same post.
      await db
        .update(scheduledPosts)
        .set({
          status: 'published',
          igMediaId: pubRes.id,
          metaChildIdsJson: null,
          containerCreatedAt: null,
          errorMessage: null,
          updatedAt: Date.now(),
        })
        .where(eq(scheduledPosts.id, claimed.id));

      try {
        await bindRulesForPublishedPost(db, adapters, claimed, pubRes.id, acct);
      } catch (attachErr) {
        console.warn('Scheduled post auto-attach failed:', attachErr);
      }

      await deleteR2Objects(config, r2Keys).catch(() => {});
      published += 1;
    } catch (err) {
      try {
        if (publishedMediaId) {
          // Already live on Instagram — only bookkeeping remains. Never
          // reset to scheduled (that would double-publish).
          await db
            .update(scheduledPosts)
            .set({
              status: 'published',
              igMediaId: publishedMediaId,
              metaChildIdsJson: null,
              containerCreatedAt: null,
              updatedAt: Date.now(),
            })
            .where(eq(scheduledPosts.id, claimed.id));
        } else if (
          err instanceof MetaApiError &&
          err.isMediaNotReady &&
          !err.isContainerExpired
        ) {
          const outcome = await rescheduleOrTimeoutPending(
            db,
            claimed.id,
            containerCreatedAt,
          );
          if (outcome === 'failed') failed += 1;
        } else if (err instanceof MetaApiError && err.isRateLimited) {
          // Transient Meta rate limit: preserve already-created child/parent
          // container IDs and do NOT burn retryCount; retry on a later tick.
          await db
            .update(scheduledPosts)
            .set({
              status: 'scheduled',
              scheduledAt: Date.now() + 2 * CONTAINER_RECHECK_DELAY_MS,
              updatedAt: Date.now(),
              errorMessage: 'Meta API rate limited; retrying shortly',
            })
            .where(eq(scheduledPosts.id, claimed.id));
        } else if (err instanceof MetaApiError && err.isContainerExpired) {
          const nextRetry = claimed.retryCount + 1;
          const shouldFail = nextRetry >= 3;
          await db
            .update(scheduledPosts)
            .set({
              status: shouldFail ? 'failed' : 'scheduled',
              retryCount: nextRetry,
              metaCreationId: null,
              metaChildIdsJson: null,
              containerCreatedAt: null,
              scheduledAt: shouldFail ? claimed.scheduledAt : Date.now() + 30_000,
              updatedAt: Date.now(),
              errorMessage: 'Instagram media container expired; retrying upload',
            })
            .where(eq(scheduledPosts.id, claimed.id));
          failed += 1;
        } else if (err instanceof MetaApiError && err.isTokenInvalid) {
          if (acctRef) {
            await db
              .update(igAccounts)
              .set({ isActive: 0 })
              .where(eq(igAccounts.id, acctRef.id));
            await invalidateAccountCache(
              adapters,
              acctRef.igUserId,
              acctRef.igAppScopedId,
            );
            console.error(
              `[scheduler] Instagram token invalid (code 190) for @${acctRef.username} (${acctRef.igUserId}); account deactivated.`,
            );
          }
          // Keep the media: reconnecting the account should let the creator
          // reschedule without re-uploading (and re-charging post quota).
          await db
            .update(scheduledPosts)
            .set({
              status: 'failed',
              updatedAt: Date.now(),
              errorMessage:
                err instanceof Error ? err.message : 'Instagram token invalid',
            })
            .where(eq(scheduledPosts.id, claimed.id));
          failed += 1;
        } else {
          const nextRetry = claimed.retryCount + 1;
          const shouldFail = nextRetry >= 3;
          await db
            .update(scheduledPosts)
            .set({
              status: shouldFail ? 'failed' : 'scheduled',
              retryCount: nextRetry,
              metaCreationId: null,
              metaChildIdsJson: null,
              containerCreatedAt: null,
              scheduledAt: shouldFail ? claimed.scheduledAt : Date.now() + 120_000,
              updatedAt: Date.now(),
              errorMessage:
                err instanceof Error ? err.message : 'Scheduled publish failed',
            })
            .where(eq(scheduledPosts.id, claimed.id));
          // Keep R2 media on failure so creators can edit caption/time/format
          // and retry without re-uploading or burning post quota. Aged failed
          // post media is pruned after 30 days by runDailyMaintenanceCron.
          failed += 1;
        }
      } catch (dbErr) {
        console.error('Failed to record scheduled post outcome:', dbErr);
      }
    }
  }

  return { published, failed };
}
