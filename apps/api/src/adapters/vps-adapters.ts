import type { Redis } from 'ioredis';
import type { Queue } from 'bullmq';
import type { QueueJob, RuntimeAdapters } from './types.js';

const INCR_WITH_EXPIRE_LUA = `
local val = redis.call('INCR', KEYS[1])
if val == 1 then
  redis.call('EXPIRE', KEYS[1], tonumber(ARGV[1]))
end
return val
`;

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
      try {
        return JSON.parse(raw) as T;
      } catch {
        await redis.del(`cache:${key}`).catch(() => {});
        return null;
      }
    },

    async cacheSet<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
      await redis.set(`cache:${key}`, JSON.stringify(value), 'EX', ttlSeconds);
    },

    async cacheDelete(key: string): Promise<void> {
      await redis.del(`cache:${key}`);
    },

    async incrementCounter(key: string, windowSeconds: number): Promise<number> {
      const redisKey = `cnt:${key}`;
      const val = await redis.eval(
        INCR_WITH_EXPIRE_LUA,
        1,
        redisKey,
        String(windowSeconds),
      );
      return Number(val);
    },
  };
}
