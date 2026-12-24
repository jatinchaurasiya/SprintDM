import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import Database from 'better-sqlite3';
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

cron.schedule('* * * * *', () => {
  void runDueScheduledPosts(db, config, adapters);
  void runDueAutomationReminders(db, config, adapters);
});

cron.schedule('0 2 * * *', () => {
  void runDailyMaintenanceCron(db, config);
});

const app = createApp(() => ({
  getDb: () => db,
  getConfig: () => config,
  getAdapters: () => adapters,
}));

const port = Number(process.env.PORT ?? '3000');
serve({ fetch: app.fetch, port }, (info) => {
  console.log(`SprintDM VPS API running on http://0.0.0.0:${info.port}`);
});
