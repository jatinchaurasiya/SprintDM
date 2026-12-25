import { sql } from 'drizzle-orm';
import type { QueueJob, RuntimeAdapters } from './types.js';
import type { AppDb } from '../db/index.js';
import { rateCounters } from '../db/schema.js';
import {
  enqueueDurableJob,
  markJobCompleted,
  markJobFailedOrRetry,
} from '../services/job-queue.js';

const CACHE_ORIGIN = 'https://cache.sprintdm.internal/';

// Fallback counter used only when no DB is bound (tests/local). Production
// Workers pass the D1 db so hourly caps are global, not per-isolate.
const memoryCounters = new Map<string, { count: number; expiresAt: number }>();

export type JobRunner = (job: QueueJob) => Promise<void>;

export function createWorkerAdapters(
  ctx: ExecutionContext,
  getJobRunner: () => JobRunner,
  db?: AppDb,
): RuntimeAdapters {
  return {
    async enqueue(job: QueueJob): Promise<void> {
      // P1-5: Persist jobs durably in D1 `job_queue` so delayed retries
      // (e.g. 120s rate-limit backoff) are NEVER truncated to 25s and isolate
      // evictions never silently drop webhook automation jobs.
      if (db) {
        if (job.delayMs && job.delayMs > 0) {
          await enqueueDurableJob(db, job, 'pending');
          return;
        }
        const jobId = await enqueueDurableJob(db, job, 'processing');
        const task = (async () => {
          try {
            await getJobRunner()(job);
            await markJobCompleted(db, jobId);
          } catch (err) {
            console.error(`[worker-queue] Job failed (${job.type}, ${jobId}):`, err);
            await markJobFailedOrRetry(db, jobId, err).catch((qErr) => {
              console.error('[worker-queue] Failed to update job retry state:', qErr);
            });
          }
        })();
        ctx.waitUntil(task);
        return;
      }

      const task = (async () => {
        try {
          await getJobRunner()(job);
        } catch (err) {
          console.error(`[worker-queue] Unhandled job error (${job.type}):`, err);
        }
      })();
      ctx.waitUntil(task);
    },

    async cacheGet<T>(key: string): Promise<T | null> {
      try {
        const cache = (caches as unknown as { default?: Cache }).default;
        if (!cache) return null;
        const res = await cache.match(new Request(CACHE_ORIGIN + encodeURIComponent(key)));
        if (!res) return null;
        return (await res.json()) as T;
      } catch {
        return null;
      }
    },

    async cacheSet<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
      try {
        const cache = (caches as unknown as { default?: Cache }).default;
        if (!cache) return;
        const req = new Request(CACHE_ORIGIN + encodeURIComponent(key));
        const res = new Response(JSON.stringify(value), {
          headers: {
            'Content-Type': 'application/json',
            'Cache-Control': `public, max-age=${ttlSeconds}`,
          },
        });
        await cache.put(req, res);
      } catch {
        // Ignore cache write errors
      }
    },

    async cacheDelete(key: string): Promise<void> {
      try {
        const cache = (caches as unknown as { default?: Cache }).default;
        if (!cache) return;
        await cache.delete(new Request(CACHE_ORIGIN + encodeURIComponent(key)));
      } catch {
        // Ignore
      }
    },

    async incrementCounter(key: string, windowSeconds: number): Promise<number> {
      if (db) {
        const bucketStart =
          Math.floor(Date.now() / (windowSeconds * 1000)) * (windowSeconds * 1000);
        const counterKey = `${key}:${bucketStart}`;
        const rows = await db
          .insert(rateCounters)
          .values({ key: counterKey, count: 1, windowStart: bucketStart })
          .onConflictDoUpdate({
            target: rateCounters.key,
            set: { count: sql`${rateCounters.count} + 1` },
          })
          .returning({ count: rateCounters.count });
        return rows[0]?.count ?? 1;
      }
      const now = Date.now();
      const current = memoryCounters.get(key);
      if (!current || current.expiresAt <= now) {
        memoryCounters.set(key, {
          count: 1,
          expiresAt: now + windowSeconds * 1000,
        });
        return 1;
      }
      current.count += 1;
      return current.count;
    },
  };
}
