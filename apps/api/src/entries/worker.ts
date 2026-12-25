import { AsyncLocalStorage } from 'node:async_hooks';
import { META_GRAPH_VERSION } from '@sprintdm/shared';
import type { AppConfig, QueueJob } from '../adapters/types.js';
import { createWorkerAdapters } from '../adapters/worker-adapters.js';
import { createApp, dispatchQueueJob } from '../app.js';
import { assertRequiredSecrets } from '../lib/env-check.js';
import { setWorkerR2BucketResolver } from '../lib/r2.js';
import { createD1Db } from '../db/index.js';
import { runDailyMaintenanceCron } from '../services/meta-oauth.js';
import { runDueScheduledPosts } from '../services/scheduler.js';
import { runDueAutomationReminders } from '../services/automation.js';
import { runDueQueuedJobs } from '../services/job-queue.js';

export interface WorkerEnv {
  DB: D1Database;
  MEDIA_BUCKET?: R2Bucket;
  RUNTIME_TARGET?: string;
  SITE_URL?: string;
  APP_URL?: string;
  API_URL?: string;
  JWT_SECRET: string;
  TOKEN_ENCRYPTION_KEY: string;
  INSTAGRAM_APP_ID?: string;
  INSTAGRAM_APP_SECRET?: string;
  META_APP_ID?: string;
  META_APP_SECRET?: string;
  META_LOGIN_CONFIG_ID?: string;
  META_WEBHOOK_VERIFY_TOKEN?: string;
  META_OAUTH_REDIRECT_URI?: string;
  META_GRAPH_VERSION?: string;
  R2_ACCOUNT_ID?: string;
  R2_ACCESS_KEY_ID?: string;
  R2_SECRET_ACCESS_KEY?: string;
  R2_BUCKET_NAME?: string;
  R2_PUBLIC_BASE_URL?: string;
  DODO_API_KEY?: string;
  DODO_WEBHOOK_SECRET?: string;
  DODO_PRODUCT_ID_LIFETIME?: string;
  DODO_CHECKOUT_URL?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_REDIRECT_URI?: string;
  DEV_LOGIN_ENABLED?: string;
}

function buildConfig(env: WorkerEnv): AppConfig {
  const config: AppConfig = {
    runtimeTarget: 'cloudflare',
    siteUrl: (env.SITE_URL ?? 'https://sprintdm.site').replace(/\/$/, ''),
    appUrl: (env.APP_URL ?? 'https://app.sprintdm.site').replace(/\/$/, ''),
    apiUrl: (env.API_URL ?? 'https://api.sprintdm.site').replace(/\/$/, ''),
    jwtSecret: env.JWT_SECRET,
    tokenEncryptionKey: env.TOKEN_ENCRYPTION_KEY,
    instagramAppId: env.INSTAGRAM_APP_ID ?? '',
    instagramAppSecret: env.INSTAGRAM_APP_SECRET ?? '',
    metaAppId: env.META_APP_ID ?? '',
    metaAppSecret: env.META_APP_SECRET ?? '',
    metaLoginConfigId: env.META_LOGIN_CONFIG_ID ?? '',
    metaWebhookVerifyToken: env.META_WEBHOOK_VERIFY_TOKEN ?? '',
    metaOauthRedirectUri:
      env.META_OAUTH_REDIRECT_URI ?? 'https://api.sprintdm.site/api/ig/callback',
    metaGraphVersion: env.META_GRAPH_VERSION ?? META_GRAPH_VERSION,
    r2AccountId: env.R2_ACCOUNT_ID ?? '',
    r2AccessKeyId: env.R2_ACCESS_KEY_ID ?? '',
    r2SecretAccessKey: env.R2_SECRET_ACCESS_KEY ?? '',
    r2BucketName: env.R2_BUCKET_NAME ?? 'sprintdm-media',
    r2PublicBaseUrl: env.R2_PUBLIC_BASE_URL ?? 'https://media.sprintdm.site',
    dodoApiKey: env.DODO_API_KEY ?? '',
    dodoWebhookSecret: env.DODO_WEBHOOK_SECRET ?? '',
    dodoProductIdLifetime: env.DODO_PRODUCT_ID_LIFETIME ?? '',
    dodoCheckoutUrl: env.DODO_CHECKOUT_URL ?? '',
    googleClientId: env.GOOGLE_CLIENT_ID ?? '',
    googleClientSecret: env.GOOGLE_CLIENT_SECRET ?? '',
    googleRedirectUri:
      env.GOOGLE_REDIRECT_URI ??
      `${env.API_URL ?? 'https://api.sprintdm.site'}/api/auth/google/callback`,
    devLoginEnabled: env.DEV_LOGIN_ENABLED === 'true',
  };
  assertRequiredSecrets(config);
  return config;
}

interface WorkerRequestContext {
  db: ReturnType<typeof createD1Db>;
  config: AppConfig;
  adapters: ReturnType<typeof createWorkerAdapters>;
  r2Bucket: R2Bucket | null;
}

const requestStorage = new AsyncLocalStorage<WorkerRequestContext>();
setWorkerR2BucketResolver(() => requestStorage.getStore()?.r2Bucket ?? null);

const workerApp = createApp(() => {
  const store = requestStorage.getStore();
  if (!store) {
    throw new Error('Worker request context missing');
  }
  return {
    getDb: () => store.db,
    getConfig: () => store.config,
    getAdapters: () => store.adapters,
  };
});

export default {
  async fetch(
    request: Request,
    env: WorkerEnv,
    ctx: ExecutionContext,
  ): Promise<Response> {
    const db = createD1Db(env.DB);
    const config = buildConfig(env);
    let adapters!: ReturnType<typeof createWorkerAdapters>;
    adapters = createWorkerAdapters(
      ctx,
      () => (job: QueueJob) => dispatchQueueJob(db, config, adapters, job),
      db,
    );

    return requestStorage.run(
      { db, config, adapters, r2Bucket: env.MEDIA_BUCKET ?? null },
      () => workerApp.fetch(request, env, ctx),
    );
  },

  async scheduled(
    controller: ScheduledController,
    env: WorkerEnv,
    ctx: ExecutionContext,
  ): Promise<void> {
    const db = createD1Db(env.DB);
    const config = buildConfig(env);
    let adapters!: ReturnType<typeof createWorkerAdapters>;
    adapters = createWorkerAdapters(
      ctx,
      () => (job: QueueJob) => dispatchQueueJob(db, config, adapters, job),
      db,
    );

    const runCtx: WorkerRequestContext = {
      db,
      config,
      adapters,
      r2Bucket: env.MEDIA_BUCKET ?? null,
    };

    if (controller.cron === '0 2 * * *') {
      ctx.waitUntil(
        requestStorage.run(runCtx, () =>
          runDailyMaintenanceCron(db, config).catch((err) => {
            console.error('[cron] Daily maintenance failed:', err);
          }),
        ),
      );
    } else {
      ctx.waitUntil(
        requestStorage.run(runCtx, () =>
          Promise.allSettled([
            runDueQueuedJobs(db, (job: QueueJob) =>
              dispatchQueueJob(db, config, adapters, job),
            ),
            runDueScheduledPosts(db, config, adapters),
            runDueAutomationReminders(db, config, adapters),
          ]).then((results) => {
            const labels = [
              'runDueQueuedJobs',
              'runDueScheduledPosts',
              'runDueAutomationReminders',
            ];
            results.forEach((result, idx) => {
              if (result.status === 'rejected') {
                console.error(`[cron] ${labels[idx]} failed:`, result.reason);
              }
            });
          }),
        ),
      );
    }
  },
};
