import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type {
  AppConfig,
  HonoVariables,
  QueueJob,
  RuntimeAdapters,
} from './adapters/types.js';
import type { AppDb } from './db/index.js';
import { healthRoutes } from './routes/health.js';
import { authRoutes } from './routes/auth.js';
import { igAccountRoutes } from './routes/ig-accounts.js';
import { ruleRoutes } from './routes/rules.js';
import { schedulerRoutes } from './routes/scheduler.js';
import { bioApiRoutes, bioPublicRoutes } from './routes/bio.js';
import { analyticsRoutes } from './routes/analytics.js';
import { billingRoutes } from './routes/billing.js';
import { webhookRoutes } from './routes/webhooks.js';
import {
  processCommentEvent,
  processFollowGatePostback,
  processMessagingTextEvent,
  type CommentWebhookPayload,
  type DirectMessageWebhookPayload,
  type PostbackWebhookPayload,
} from './services/automation.js';

export interface AppDependencies {
  getDb: () => AppDb;
  getConfig: () => AppConfig;
  getAdapters: () => RuntimeAdapters;
}

export async function dispatchQueueJob(
  db: AppDb,
  config: AppConfig,
  adapters: RuntimeAdapters,
  job: QueueJob,
): Promise<void> {
  switch (job.type) {
    case 'PROCESS_COMMENT':
      await processCommentEvent(
        db,
        config,
        adapters,
        job.payload as unknown as CommentWebhookPayload,
      );
      break;
    case 'PROCESS_POSTBACK':
      await processFollowGatePostback(
        db,
        config,
        adapters,
        job.payload as unknown as PostbackWebhookPayload,
      );
      break;
    case 'PROCESS_STORY_EVENT':
    case 'PROCESS_DM_KEYWORD':
      await processMessagingTextEvent(
        db,
        config,
        adapters,
        job.payload as unknown as DirectMessageWebhookPayload,
      );
      break;
  }
}

export function createApp(
  depsFactory: (c: unknown) => AppDependencies,
): Hono<{ Variables: HonoVariables }> {
  const app = new Hono<{ Variables: HonoVariables }>();

  app.use('*', async (c, next) => {
    const deps = depsFactory(c);
    c.set('db', deps.getDb());
    c.set('config', deps.getConfig());
    c.set('adapters', deps.getAdapters());
    await next();
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('Referrer-Policy', 'no-referrer');
    c.header('Cache-Control', 'no-store');
  });

  app.use('/api/*', async (c, next) => {
    const appUrl = c.get('config').appUrl;
    const allowedOrigins = new Set([
      appUrl,
      // Local dev origin is trusted only when the app itself runs on http;
      // production (https) configs never trust a developer port.
      ...(appUrl.startsWith('http://') ? ['http://localhost:5173'] : []),
    ]);
    const middleware = cors({
      origin: (origin) => (origin && allowedOrigins.has(origin) ? origin : appUrl),
      credentials: true,
      allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Content-Type', 'Authorization'],
    });
    return middleware(c, next);
  });

  app.route('/', healthRoutes);
  app.route('/webhooks', webhookRoutes);
  app.route('/u', bioPublicRoutes);

  app.route('/api/auth', authRoutes);
  app.route('/api/ig', igAccountRoutes);
  app.route('/api/rules', ruleRoutes);
  app.route('/api/scheduler', schedulerRoutes);
  app.route('/api/bio', bioApiRoutes);
  app.route('/api/analytics', analyticsRoutes);
  app.route('/api/billing', billingRoutes);

  app.onError((err, c) => {
    console.error('Unhandled API Error:', err);
    return c.json({ error: 'Internal server error' }, 500);
  });

  return app;
}
