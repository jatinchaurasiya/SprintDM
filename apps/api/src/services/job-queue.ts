import { and, asc, eq, lt, lte, sql } from 'drizzle-orm';
import type { QueueJob } from '../adapters/types.js';
import type { AppDb } from '../db/index.js';
import { jobQueue } from '../db/schema.js';
import { safeJsonParse } from '../lib/db-errors.js';

const STALE_PROCESSING_MS = 5 * 60_000;
const TICK_MAX_JOBS = 20;
const TICK_TIME_BUDGET_MS = 18_000;
const BASE_BACKOFF_MS = 30_000;

export function computeRetryBackoffMs(attempts: number): number {
  // Exponential backoff: 30s, 2m, 8m (capped at 15m)
  const delay = BASE_BACKOFF_MS * 4 ** Math.max(0, attempts - 1);
  return Math.min(delay, 15 * 60_000);
}

/**
 * Persist a job durably in `job_queue` so Cloudflare Workers never lose
 * delayed retries (e.g. 120s rate-limit backoff) or crash-interrupted jobs.
 */
export async function enqueueDurableJob(
  db: AppDb,
  job: QueueJob,
  initialStatus: 'pending' | 'processing' = 'pending',
): Promise<string> {
  const now = Date.now();
  const id = crypto.randomUUID();
  const runAt = now + Math.max(0, job.delayMs ?? 0);
  await db.insert(jobQueue).values({
    id,
    type: job.type,
    payloadJson: JSON.stringify(job.payload),
    status: initialStatus,
    attempts: initialStatus === 'processing' ? 1 : 0,
    maxAttempts: 4,
    runAt,
    lastError: null,
    createdAt: now,
    updatedAt: now,
  });
  return id;
}

export async function markJobCompleted(db: AppDb, id: string): Promise<void> {
  await db
    .update(jobQueue)
    .set({ status: 'completed', lastError: null, updatedAt: Date.now() })
    .where(eq(jobQueue.id, id));
}

export async function markJobFailedOrRetry(
  db: AppDb,
  id: string,
  err: unknown,
): Promise<'retry' | 'failed'> {
  const now = Date.now();
  const message = (err instanceof Error ? err.message : String(err)).slice(0, 400);
  const [row] = await db
    .select({ attempts: jobQueue.attempts, maxAttempts: jobQueue.maxAttempts })
    .from(jobQueue)
    .where(eq(jobQueue.id, id))
    .limit(1);
  if (!row) return 'failed';

  if (row.attempts >= row.maxAttempts) {
    await db
      .update(jobQueue)
      .set({ status: 'failed', lastError: message, updatedAt: now })
      .where(eq(jobQueue.id, id));
    return 'failed';
  }

  const nextRunAt = now + computeRetryBackoffMs(row.attempts);
  await db
    .update(jobQueue)
    .set({
      status: 'pending',
      runAt: nextRunAt,
      lastError: message,
      updatedAt: now,
    })
    .where(eq(jobQueue.id, id));
  return 'retry';
}

/**
 * Process due jobs from the durable `job_queue` table.
 * Reaps stale `processing` rows from evicted Worker isolates first, then
 * claims and dispatches due jobs atomically within a bounded time budget.
 */
export async function runDueQueuedJobs(
  db: AppDb,
  runner: (job: QueueJob) => Promise<void>,
): Promise<{ processed: number; retried: number; failed: number }> {
  const now = Date.now();
  let processed = 0;
  let retried = 0;
  let failed = 0;

  // Reap jobs stuck in `processing` due to isolate eviction / deploy
  const stale = await db
    .select({
      id: jobQueue.id,
      attempts: jobQueue.attempts,
      maxAttempts: jobQueue.maxAttempts,
    })
    .from(jobQueue)
    .where(
      and(
        eq(jobQueue.status, 'processing'),
        lt(jobQueue.updatedAt, now - STALE_PROCESSING_MS),
      ),
    )
    .limit(10);

  for (const row of stale) {
    if (row.attempts >= row.maxAttempts) {
      await db
        .update(jobQueue)
        .set({
          status: 'failed',
          lastError: 'Worker evicted before job completion',
          updatedAt: now,
        })
        .where(eq(jobQueue.id, row.id));
      failed += 1;
    } else {
      await db
        .update(jobQueue)
        .set({
          status: 'pending',
          runAt: now,
          lastError: 'Reaped after stalled processing',
          updatedAt: now,
        })
        .where(eq(jobQueue.id, row.id));
    }
  }

  const startedAt = Date.now();
  const due = await db
    .select()
    .from(jobQueue)
    .where(and(eq(jobQueue.status, 'pending'), lte(jobQueue.runAt, now)))
    .orderBy(asc(jobQueue.runAt))
    .limit(TICK_MAX_JOBS);

  for (const item of due) {
    if (Date.now() - startedAt >= TICK_TIME_BUDGET_MS) break;

    const claimed = await db
      .update(jobQueue)
      .set({
        status: 'processing',
        attempts: sql`${jobQueue.attempts} + 1`,
        updatedAt: Date.now(),
      })
      .where(and(eq(jobQueue.id, item.id), eq(jobQueue.status, 'pending')))
      .returning();

    const row = claimed[0];
    if (!row) continue;

    const payload = safeJsonParse<Record<string, unknown> | null>(
      row.payloadJson,
      null,
      `job_queue:${row.id}`,
    );
    if (!payload) {
      await db
        .update(jobQueue)
        .set({
          status: 'failed',
          lastError: 'Malformed payload JSON',
          updatedAt: Date.now(),
        })
        .where(eq(jobQueue.id, row.id));
      failed += 1;
      continue;
    }

    try {
      await runner({ type: row.type, payload });
      await markJobCompleted(db, row.id);
      processed += 1;
    } catch (err) {
      const outcome = await markJobFailedOrRetry(db, row.id, err);
      if (outcome === 'failed') failed += 1;
      else retried += 1;
    }
  }

  return { processed, retried, failed };
}
