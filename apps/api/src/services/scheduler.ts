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

async function pollContainerReady(
  creationId: string,
  token: string,
  config: AppConfig,
  graphBaseUrl: string,
): Promise<boolean> {
  for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt++) {
    const statusRes = await getContainerStatus(
      creationId,
      token,
      config.metaGraphVersion,
      graphBaseUrl,
    );
    if (statusRes.status_code === 'FINISHED') return true;
    if (statusRes.status_code === 'ERROR') {
      throw new Error(
        `Meta media processing failed: ${statusRes.status ?? 'ERROR'}`,
      );
    }
    await new Promise((r) => setTimeout(r, POLL_DELAY_MS));
  }
  return false;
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
      await deleteR2Objects(config, keys).catch(() => {});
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
    let acctRef: { id: string; igUserId: string; username: string } | null = null;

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
      acctRef = { id: acct.id, igUserId: acct.igUserId, username: acct.username };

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
          // CAROUSEL: wait for every child container before creating the parent
          const childIds: string[] = [];
          for (const u of urls) {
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
            const childReady = await pollContainerReady(
              child.id,
              token,
              config,
              graphBaseUrl,
            );
            if (!childReady) {
              timedOut = true;
              throw new Error('Carousel child still processing after timeout');
            }
            childIds.push(child.id);
          }
          const parent = await createMediaContainer(
            acct.igUserId,
            {
              media_type: 'CAROUSEL',
              children: childIds.join(','),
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

      if (claimed.mediaType !== 'IMAGE') {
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
          errorMessage: null,
          updatedAt: Date.now(),
        })
        .where(eq(scheduledPosts.id, claimed.id));

      try {
        const attachNow = Date.now();
        if (claimed.autoAttachRuleId) {
          await db
            .update(automationRules)
            .set({
              mediaId: pubRes.id,
              mediaCaptionPreview: claimed.caption ? claimed.caption.slice(0, 180) : null,
              updatedAt: attachNow,
            })
            .where(
              and(
                eq(automationRules.id, claimed.autoAttachRuleId),
                eq(automationRules.userId, claimed.userId),
                eq(automationRules.igAccountId, claimed.igAccountId),
              ),
            );
        }

        // Also bind any armed "Next post or Reel" rules waiting for the next upload
        await db
          .update(automationRules)
          .set({
            mediaId: pubRes.id,
            mediaCaptionPreview: claimed.caption ? claimed.caption.slice(0, 180) : null,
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

        await invalidateAccountCache(adapters, acct.igUserId);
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
        } else if (timedOut) {
          // Container still processing at Meta: keep its id and resume next tick.
          await db
            .update(scheduledPosts)
            .set({
              status: 'scheduled',
              scheduledAt: Date.now() + 60_000,
              updatedAt: Date.now(),
              errorMessage: 'Waiting for Meta media processing',
            })
            .where(eq(scheduledPosts.id, claimed.id));
        } else if (err instanceof MetaApiError && err.isTokenInvalid) {
          if (acctRef) {
            await db
              .update(igAccounts)
              .set({ isActive: 0 })
              .where(eq(igAccounts.id, acctRef.id));
            await invalidateAccountCache(adapters, acctRef.igUserId);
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
              scheduledAt: shouldFail ? claimed.scheduledAt : Date.now() + 120_000,
              updatedAt: Date.now(),
              errorMessage:
                err instanceof Error ? err.message : 'Scheduled publish failed',
            })
            .where(eq(scheduledPosts.id, claimed.id));
          if (shouldFail) {
            await deleteR2Objects(config, r2Keys).catch(() => {});
          }
          failed += 1;
        }
      } catch (dbErr) {
        console.error('Failed to record scheduled post outcome:', dbErr);
      }
    }
  }

  return { published, failed };
}
