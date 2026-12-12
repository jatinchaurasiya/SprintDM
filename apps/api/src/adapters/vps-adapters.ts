import type { Redis } from 'ioredis';
import type { Queue } from 'bullmq';
import type { QueueJob, RuntimeAdapters } from './types.js';

export function createVpsAdapters(
  redis: Redis,
  queue: Queue<QueueJob>,
): RuntimeAdapters {
  return {
    async enqueue(job: QueueJob): Promise<void> {
      await queue.add(job.type, job, {
        delay: job.delayMs ?? 0,
        attempts: 4,
        backoff: { type: 'exponential', delay: 30_000 },
        removeOnComplete: 500,
        removeOnFail: 1000,
      });
    },

    async cacheGet<T>(key: string): Promise<T | null> {
      const raw = await redis.get(`cache:${key}`);
      if (!raw) return null;
      return JSON.parse(raw) as T;
    },

    async cacheSet<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
      await redis.set(`cache:${key}`, JSON.stringify(value), 'EX', ttlSeconds);
    },

    async cacheDelete(key: string): Promise<void> {
      await redis.del(`cache:${key}`);
    },

    async incrementCounter(key: string, windowSeconds: number): Promise<number> {
      const redisKey = `cnt:${key}`;
      const val = await redis.incr(redisKey);
      if (val === 1) {
        await redis.expire(redisKey, windowSeconds);
      }
      return val;
    },
  };
}
