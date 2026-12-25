import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { drizzle as drizzleBetterSqlite } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { serve } from '@hono/node-server';
import { Queue, Worker } from 'bullmq';
import { Redis } from 'ioredis';
import cron from 'node-cron';
import { META_GRAPH_VERSION } from '@sprintdm/shared';
import type { AppConfig, QueueJob } from '../adapters/types.js';
import { createVpsAdapters } from '../adapters/vps-adapters.js';
import { createApp, dispatchQueueJob } from '../app.js';
import { assertRequiredSecrets } from '../lib/env-check.js';
import { createSqliteDb } from '../db/index.js';
import { runDailyMaintenanceCron } from '../services/meta-oauth.js';
import { runDueScheduledPosts } from '../services/scheduler.js';
import { runDueAutomationReminders } from '../services/automation.js';

function loadConfig(): AppConfig {
  return {
    runtimeTarget: 'vps',
    siteUrl: (process.env.SITE_URL ?? 'https://sprintdm.site').replace(/\/$/, ''),
    appUrl: (process.env.APP_URL ?? 'https://app.sprintdm.site').replace(/\/$/, ''),
    apiUrl: (process.env.API_URL ?? 'https://api.sprintdm.site').replace(/\/$/, ''),
    jwtSecret: process.env.JWT_SECRET ?? '',
    tokenEncryptionKey: process.env.TOKEN_ENCRYPTION_KEY ?? '',
    instagramAppId: process.env.INSTAGRAM_APP_ID ?? '',
    instagramAppSecret: process.env.INSTAGRAM_APP_SECRET ?? '',
    metaAppId: process.env.META_APP_ID ?? '',
    metaAppSecret: process.env.META_APP_SECRET ?? '',
    metaLoginConfigId: process.env.META_LOGIN_CONFIG_ID ?? '',
    metaWebhookVerifyToken: process.env.META_WEBHOOK_VERIFY_TOKEN ?? '',
    metaOauthRedirectUri:
      process.env.META_OAUTH_REDIRECT_URI ??
      'https://api.sprintdm.site/api/ig/callback',
    metaGraphVersion: process.env.META_GRAPH_VERSION ?? META_GRAPH_VERSION,
    r2AccountId: process.env.R2_ACCOUNT_ID ?? '',
    r2AccessKeyId: process.env.R2_ACCESS_KEY_ID ?? '',
    r2SecretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? '',
    r2BucketName: process.env.R2_BUCKET_NAME ?? 'sprintdm-media',
    r2PublicBaseUrl:
      process.env.R2_PUBLIC_BASE_URL ?? 'https://media.sprintdm.site',
    dodoApiKey: process.env.DODO_API_KEY ?? '',
    dodoWebhookSecret: process.env.DODO_WEBHOOK_SECRET ?? '',
    dodoProductIdLifetime: process.env.DODO_PRODUCT_ID_LIFETIME ?? '',
    dodoCheckoutUrl: process.env.DODO_CHECKOUT_URL ?? '',
    googleClientId: process.env.GOOGLE_CLIENT_ID ?? '',
    googleClientSecret: process.env.GOOGLE_CLIENT_SECRET ?? '',
    googleRedirectUri:
      process.env.GOOGLE_REDIRECT_URI ??
      `${process.env.API_URL ?? 'https://api.sprintdm.site'}/api/auth/google/callback`,
    devLoginEnabled: process.env.DEV_LOGIN_ENABLED === 'true',
  };
}

const config = loadConfig();
assertRequiredSecrets(config);
const dbPath = process.env.DATABASE_PATH ?? './data/sprintdm.db';
mkdirSync(dirname(dbPath), { recursive: true });

const sqlite = new Database(dbPath);
sqlite.pragma('journal_mode = WAL');
sqlite.pragma('synchronous = NORMAL');
sqlite.pragma('foreign_keys = ON');
const db = createSqliteDb(sqlite);
const migrationsFolder = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../db/migrations',
);
migrate(drizzleBetterSqlite(sqlite), { migrationsFolder });

const redisUrl = process.env.REDIS_URL ?? 'redis://127.0.0.1:6379';
const redis = new Redis(redisUrl, { maxRetriesPerRequest: null });
const queue = new Queue<QueueJob>('sprintdm-jobs', { connection: redis });
const adapters = createVpsAdapters(redis, queue);

const worker = new Worker<QueueJob>(
  'sprintdm-jobs',
  async (job) => {
    await dispatchQueueJob(db, config, adapters, job.data);
  },
  { connection: redis, concurrency: 20 },
);
worker.on('failed', (job, err) => {
  console.error(`Queue job ${job?.id} (${job?.name}) failed:`, err.message);
});

const RELEASE_LOCK_LUA = `
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
end
return 0
`;

async function withCronLock(
  lockName: string,
  ttlSeconds: number,
  fn: () => Promise<unknown>,
): Promise<void> {
  const key = `cron:lock:${lockName}`;
  const ownerToken = crypto.randomUUID();
  const acquired = await redis.set(key, ownerToken, 'EX', ttlSeconds, 'NX');
  if (acquired !== 'OK') return;
  try {
    await fn();
  } finally {
    await redis.eval(RELEASE_LOCK_LUA, 1, key, ownerToken).catch(() => {});
  }
}

let postsRunning = false;
let remindersRunning = false;
let maintenanceRunning = false;

cron.schedule('* * * * *', () => {
  if (!postsRunning) {
    postsRunning = true;
    withCronLock('scheduled-posts', 55, () =>
      runDueScheduledPosts(db, config, adapters),
    )
      .catch((err) => {
        console.error('[cron] runDueScheduledPosts failed:', err);
      })
      .finally(() => {
        postsRunning = false;
      });
  }
  if (!remindersRunning) {
    remindersRunning = true;
    withCronLock('automation-reminders', 55, () =>
      runDueAutomationReminders(db, config, adapters),
    )
      .catch((err) => {
        console.error('[cron] runDueAutomationReminders failed:', err);
      })
      .finally(() => {
        remindersRunning = false;
      });
  }
});

cron.schedule('0 2 * * *', () => {
  if (!maintenanceRunning) {
    maintenanceRunning = true;
    withCronLock('daily-maintenance', 300, () =>
      runDailyMaintenanceCron(db, config),
    )
      .catch((err) => {
        console.error('[cron] runDailyMaintenanceCron failed:', err);
      })
      .finally(() => {
        maintenanceRunning = false;
      });
  }
});

const app = createApp(() => ({
  getDb: () => db,
  getConfig: () => config,
  getAdapters: () => adapters,
}));

const port = Number(process.env.PORT ?? '3000');
const httpServer = serve({ fetch: app.fetch, port }, (info) => {
  console.log(`SprintDM VPS API running on http://0.0.0.0:${info.port}`);
});

let shuttingDown = false;
async function gracefulShutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[server] Received ${signal}, draining connections...`);
  const forceTimer = setTimeout(() => {
    console.error('[server] Forced exit after shutdown timeout');
    process.exit(1);
  }, 10_000);
  forceTimer.unref();
  try {
    for (const task of cron.getTasks().values()) {
      task.stop();
    }
    if (
      'closeAllConnections' in httpServer &&
      typeof httpServer.closeAllConnections === 'function'
    ) {
      httpServer.closeAllConnections();
    }
    await new Promise<void>((res) => httpServer.close(() => res()));
    await worker.close();
    await queue.close();
    await redis.quit();
    sqlite.close();
  } catch (err) {
    console.error('[server] Shutdown error:', err);
  } finally {
    clearTimeout(forceTimer);
    process.exit(0);
  }
}

process.on('SIGTERM', () => void gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => void gracefulShutdown('SIGINT'));
