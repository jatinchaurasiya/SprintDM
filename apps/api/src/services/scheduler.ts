import { eq, and, lte } from 'drizzle-orm';
import type { AppConfig, RuntimeAdapters } from '../adapters/types.js';
import type { AppDb } from '../db/index.js';
import { automationRules, igAccounts, scheduledPosts } from '../db/schema.js';
import { decryptSecret } from '../lib/crypto.js';
import { deleteR2Objects } from '../lib/r2.js';
import {
  createMediaContainer,
  getContainerStatus,
  publishMediaContainer,
  resolveGraphBaseUrl,
} from './meta-graph.js';
import { invalidateAccountCache } from './automation.js';

export async function runDueScheduledPosts(
  db: AppDb,
  config: AppConfig,
  adapters: RuntimeAdapters,
): Promise<{ published: number; failed: number }> {
  const now = Date.now();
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

  let published = 0;
  let failed = 0;

  for (const post of duePosts) {
    // Atomically claim the post so concurrent cron ticks never double-publish
    const claimed = await db
      .update(scheduledPosts)
      .set({ status: 'publishing' })
      .where(
        and(
          eq(scheduledPosts.id, post.id),
          eq(scheduledPosts.status, 'scheduled'),
        ),
      )
      .returning({ id: scheduledPosts.id });

    if (claimed.length === 0) continue;

    const r2Keys = JSON.parse(post.r2KeysJson) as string[];

    try {
      const [acct] = await db
        .select()
        .from(igAccounts)
        .where(eq(igAccounts.id, post.igAccountId))
        .limit(1);

      if (!acct || acct.isActive !== 1) {
        throw new Error('Connected Instagram account is inactive');
      }

      const token = await decryptSecret(
        acct.accessTokenEncrypted,
        config.tokenEncryptionKey,
      );
      const graphBaseUrl = resolveGraphBaseUrl(config);
      const baseMediaUrl = config.r2PublicBaseUrl.replace(/\/$/, '');
      const urls = r2Keys.map((k) => `${baseMediaUrl}/${k}`);

      let creationId: string;
      if (post.mediaType === 'IMAGE') {
        const res = await createMediaContainer(
          acct.igUserId,
          { image_url: urls[0], caption: post.caption },
          token,
          config.metaGraphVersion,
          graphBaseUrl,
        );
        creationId = res.id;
      } else if (post.mediaType === 'REELS') {
        const res = await createMediaContainer(
          acct.igUserId,
          { media_type: 'REELS', video_url: urls[0], caption: post.caption },
          token,
          config.metaGraphVersion,
          graphBaseUrl,
        );
        creationId = res.id;
      } else {
        // CAROUSEL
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
          childIds.push(child.id);
        }
        const parent = await createMediaContainer(
          acct.igUserId,
          {
            media_type: 'CAROUSEL',
            children: childIds.join(','),
            caption: post.caption,
          },
          token,
          config.metaGraphVersion,
          graphBaseUrl,
        );
        creationId = parent.id;
      }

      // Poll container readiness for Reels / Carousels
      if (post.mediaType !== 'IMAGE') {
        let ready = false;
        for (let attempt = 0; attempt < 10; attempt++) {
          const statusRes = await getContainerStatus(
            creationId,
            token,
            config.metaGraphVersion,
            graphBaseUrl,
          );
          if (statusRes.status_code === 'FINISHED') {
            ready = true;
            break;
          }
          if (statusRes.status_code === 'ERROR') {
            throw new Error(`Meta media processing failed: ${statusRes.status ?? 'ERROR'}`);
          }
          await new Promise((r) => setTimeout(r, 3000));
        }
        if (!ready) {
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

      await db
        .update(scheduledPosts)
        .set({ status: 'published', igMediaId: pubRes.id, errorMessage: null })
        .where(eq(scheduledPosts.id, post.id));

      if (post.autoAttachRuleId) {
        await db
          .update(automationRules)
          .set({ mediaId: pubRes.id, updatedAt: Date.now() })
          .where(
            and(
              eq(automationRules.id, post.autoAttachRuleId),
              eq(automationRules.userId, post.userId),
            ),
          );
        await invalidateAccountCache(adapters, acct.igUserId);
      }

      await deleteR2Objects(config, r2Keys);
      published += 1;
    } catch (err) {
      const nextRetry = post.retryCount + 1;
      const shouldFail = nextRetry >= 3;
      await db
        .update(scheduledPosts)
        .set({
          status: shouldFail ? 'failed' : 'scheduled',
          retryCount: nextRetry,
          scheduledAt: shouldFail ? post.scheduledAt : Date.now() + 120_000,
          errorMessage:
            err instanceof Error ? err.message : 'Scheduled publish failed',
        })
        .where(eq(scheduledPosts.id, post.id));
      if (shouldFail) {
        await deleteR2Objects(config, r2Keys);
      }
      failed += 1;
    }
  }

  return { published, failed };
}
