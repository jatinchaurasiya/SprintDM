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
const POLL_ATTEMPTS = 30;
const POLL_DELAY_MS = 10_000;
const PUBLISH_RETRY_DELAYS_MS = [2_000, 4_000];

function getPollDelayMs(attempt: number): number {
  if (attempt === 0) return 2_000;
  if (attempt === 1) return 3_000;
  if (attempt === 2) return 5_000;
  return POLL_DELAY_MS;
}

async function pollContainerReady(
  creationId: string,
  token: string,
  config: AppConfig,
  graphBaseUrl: string,
  label = 'Meta media',
): Promise<boolean> {
  for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt++) {
    const statusRes = await getContainerStatus(
      creationId,
      token,
      config.metaGraphVersion,
      graphBaseUrl,
    );
    if (statusRes.status_code === 'FINISHED') return true;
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
    await new Promise((r) => setTimeout(r, getPollDelayMs(attempt)));
  }
  return false;
}

async function publishContainerWithRetry(
  igUserId: string,
  creationId: string,
  token: string,
  config: AppConfig,
  graphBaseUrl: string,
): Promise<{ id: string }> {
  const maxAttempts = PUBLISH_RETRY_DELAYS_MS.length + 1;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      return await publishMediaContainer(
        igUserId,
        creationId,
        token,
        config.metaGraphVersion,
        graphBaseUrl,
      );
    } catch (err) {
      const canRetry =
        err instanceof MetaApiError &&
        err.isMediaNotReady &&
        !err.isContainerExpired &&
        attempt < maxAttempts - 1;
      if (!canRetry) throw err;
      await new Promise((r) => setTimeout(r, PUBLISH_RETRY_DELAYS_MS[attempt]!));
      // Re-verify container status before retrying media_publish so EXPIRED/ERROR fail fast.
      const ready = await pollContainerReady(
        creationId,
        token,
        config,
        graphBaseUrl,
      );
      if (!ready) {
        throw new MetaApiError(
          400,
          9007,
          'Meta media container still processing after timeout',
          2207027,
        );
      }
    }
  }
  throw new MetaApiError(
    400,
    9007,
    'Meta media container still processing',
    2207027,
  );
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
        .set({ status: 'published', updatedAt: Date.now() })
        .where(eq(scheduledPosts.id, stalePost.id));
      await deleteR2Objects(config, keys).catch(() => {});
      published += 1;
      continue;
    }
    if (stalePost.retryCount >= 3) {
      await db
        .update(scheduledPosts)
        .set({
          status: 'failed',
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

  const duePosts = await db
    .select()
    .from(scheduledPosts)
    .where(
      and(
        eq(scheduledPosts.status, 'scheduled'),
        lte(scheduledPosts.scheduledAt, now),
      ),
    )
    .limit(10);

  for (const post of duePosts) {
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
    let timedOut = false;
    let acctRef: {
      id: string;
      igUserId: string;
      igAppScopedId: string | null;
      username: string;
    } | null = null;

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
          // CAROUSEL: reuse already-created child containers (resumable across
          // timeouts), persist each child immediately, and poll all children in
          // parallel so multi-video carousels finish within one processing window.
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
              await db
                .update(scheduledPosts)
                .set({
                  metaChildIdsJson: serializeCarouselChildIds(r2Keys, childMap),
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

          const pollResults = await Promise.allSettled(
            orderedChildren.map((child) =>
              pollContainerReady(
                child.id,
                token,
                config,
                graphBaseUrl,
                `Slide ${child.slideNumber}`,
              ),
            ),
          );
          const rejected = pollResults.find(
            (r): r is PromiseRejectedResult => r.status === 'rejected',
          );
          if (rejected) {
            throw rejected.reason instanceof Error
              ? rejected.reason
              : new Error(String(rejected.reason));
          }
          const pendingSlides = orderedChildren
            .filter((_, idx) => {
              const res = pollResults[idx];
              return res?.status === 'fulfilled' && !res.value;
            })
            .map((c) => c.slideNumber);
          if (pendingSlides.length > 0) {
            timedOut = true;
            throw new Error(
              `Carousel slide${pendingSlides.length === 1 ? '' : 's'} ${pendingSlides.join(', ')} still processing after timeout`,
            );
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
        await db
          .update(scheduledPosts)
          .set({ metaCreationId: creationId, updatedAt: Date.now() })
          .where(eq(scheduledPosts.id, claimed.id));
      }

      // Poll container readiness for ALL media types (IMAGE, REELS, CAROUSEL).
      // Meta processes image_url asynchronously too and returns 9007 "Media ID
      // is not available" if media_publish is called before status_code=FINISHED.
      const ready = await pollContainerReady(
        creationId,
        token,
        config,
        graphBaseUrl,
      );
      if (!ready) {
        timedOut = true;
        throw new Error('Meta media container still processing after timeout');
      }

      const pubRes = await publishContainerWithRetry(
        acct.igUserId,
        creationId,
        token,
        config,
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
          errorMessage: null,
          updatedAt: Date.now(),
        })
        .where(eq(scheduledPosts.id, claimed.id));

      try {
        const attachNow = Date.now();
        const captionPreview = claimed.caption
          ? claimed.caption.slice(0, 180)
          : null;

        // Bind ALL comment rules explicitly linked to this scheduled post
        await db
          .update(automationRules)
          .set({
            mediaId: pubRes.id,
            mediaCaptionPreview: captionPreview,
            updatedAt: attachNow,
          })
          .where(
            and(
              eq(automationRules.scheduledPostId, claimed.id),
              eq(automationRules.userId, claimed.userId),
              eq(automationRules.igAccountId, claimed.igAccountId),
              eq(automationRules.triggerType, 'comment'),
              isNull(automationRules.mediaId),
            ),
          );

        // Legacy fallback: bind autoAttachRuleId only when not moved elsewhere
        if (claimed.autoAttachRuleId) {
          await db
            .update(automationRules)
            .set({
              mediaId: pubRes.id,
              scheduledPostId: claimed.id,
              mediaCaptionPreview: captionPreview,
              updatedAt: attachNow,
            })
            .where(
              and(
                eq(automationRules.id, claimed.autoAttachRuleId),
                eq(automationRules.userId, claimed.userId),
                eq(automationRules.igAccountId, claimed.igAccountId),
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
            mediaId: pubRes.id,
            mediaCaptionPreview: captionPreview,
            updatedAt: attachNow,
          })
          .where(
            and(
              eq(automationRules.igAccountId, claimed.igAccountId),
              eq(automationRules.userId, claimed.userId),
              eq(automationRules.targetScope, 'next_media'),
              eq(automationRules.isEnabled, 1),
              isNull(automationRules.mediaId),
              lte(automationRules.createdAt, attachNow),
            ),
          );

        await invalidateAccountCache(adapters, acct.igUserId, acct.igAppScopedId);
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
              updatedAt: Date.now(),
            })
            .where(eq(scheduledPosts.id, claimed.id));
        } else if (
          timedOut ||
          (err instanceof MetaApiError &&
            err.isMediaNotReady &&
            !err.isContainerExpired)
        ) {
          // Container still processing or eventually consistent at Meta:
          // keep metaCreationId and resume on the next cron tick without
          // discarding the container or burning retryCount.
          await db
            .update(scheduledPosts)
            .set({
              status: 'scheduled',
              scheduledAt: Date.now() + 60_000,
              updatedAt: Date.now(),
              errorMessage: 'Waiting for Instagram to finish processing',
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
