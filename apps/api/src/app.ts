import { Hono, type Context } from 'hono';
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
import { bioApiRoutes, bioAtRoutes, bioPublicRoutes, bioSitemapRoutes } from './routes/bio.js';
import { analyticsRoutes } from './routes/analytics.js';
import { billingRoutes } from './routes/billing.js';
import { trackingRoutes } from './routes/tracking.js';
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

function setHeaderSafe(c: Context, name: string, value: string): void {
  try {
    c.header(name, value);
  } catch {
    const headers = new Headers(c.res.headers);
    headers.set(name, value);
    c.res = new Response(c.res.body, {
      status: c.res.status,
      statusText: c.res.statusText,
      headers,
    });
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

    setHeaderSafe(c, 'X-Content-Type-Options', 'nosniff');
    if (
      c.get('config').apiUrl.startsWith('https://') &&
      !c.res.headers.has('Strict-Transport-Security')
    ) {
      setHeaderSafe(
        c,
        'Strict-Transport-Security',
        'max-age=31536000; includeSubDomains',
      );
    }
    if (!c.res.headers.has('Referrer-Policy')) {
      setHeaderSafe(c, 'Referrer-Policy', 'no-referrer');
    }
    if (!c.res.headers.has('Cache-Control')) {
      setHeaderSafe(c, 'Cache-Control', 'no-store');
    }

    const hostHeader = (c.req.header('host') ?? '').toLowerCase().split(':')[0] ?? '';
    const getHost = (urlStr: string): string => {
      try {
        return new URL(urlStr).hostname.toLowerCase();
      } catch {
        return '';
      }
    };
    const apiHost = getHost(c.get('config').apiUrl);
    const siteHost = getHost(c.get('config').siteUrl);
    const isApiHost =
      Boolean(hostHeader) &&
      hostHeader !== siteHost &&
      (hostHeader === apiHost || hostHeader.startsWith('api.'));
    if (isApiHost && !c.res.headers.has('X-Robots-Tag')) {
      setHeaderSafe(c, 'X-Robots-Tag', 'noindex, nofollow');
    }
  });

  app.use('/api/*', async (c, next) => {
    const appUrl = c.get('config').appUrl;
    const allowedOrigins = new Set([
      appUrl,
      // Local dev origin is trusted only when the app itself runs on http;
      // production (https) configs never trust a developer port.
      ...(appUrl.startsWith('http://') ? ['http://localhost:5173'] : []),
    ]);

    // P1-10: CSRF origin enforcement on state-changing cookie-auth requests.
    // SameSite=Lax treats sibling *.sprintdm.site subdomains as same-site, so
    // explicitly verify Origin / Referer / Sec-Fetch-Site on mutating verbs.
    const method = c.req.method.toUpperCase();
    if (
      method === 'POST' ||
      method === 'PUT' ||
      method === 'PATCH' ||
      method === 'DELETE'
    ) {
      const secFetchSite = c.req.header('sec-fetch-site');
      if (secFetchSite === 'cross-site') {
        return c.json({ error: 'Forbidden cross-site request' }, 403);
      }
      const originHeader = c.req.header('origin');
      if (originHeader) {
        if (!allowedOrigins.has(originHeader)) {
          return c.json({ error: 'Forbidden origin' }, 403);
        }
      } else {
        const refererHeader = c.req.header('referer');
        if (refererHeader) {
          try {
            const refererOrigin = new URL(refererHeader).origin;
            if (!allowedOrigins.has(refererOrigin)) {
              return c.json({ error: 'Forbidden origin' }, 403);
            }
          } catch {
            return c.json({ error: 'Forbidden origin' }, 403);
          }
        }
      }
    }

    const middleware = cors({
      origin: (origin) => (origin && allowedOrigins.has(origin) ? origin : appUrl),
      credentials: true,
      allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Content-Type', 'Authorization'],
      exposeHeaders: ['X-Total-Count', 'X-Truncated'],
    });
    const res = await middleware(c, next);
    if (res) {
      const headers = new Headers(res.headers);
      headers.set('X-Robots-Tag', 'noindex, nofollow');
      return new Response(res.body, {
        status: res.status,
        statusText: res.statusText,
        headers,
      });
    }
    setHeaderSafe(c, 'X-Robots-Tag', 'noindex, nofollow');
  });

  app.use('/webhooks/*', async (c, next) => {
    await next();
    setHeaderSafe(c, 'X-Robots-Tag', 'noindex, nofollow');
  });

  app.route('/', healthRoutes);
  app.route('/', bioSitemapRoutes);
  app.route('/webhooks', webhookRoutes);
  app.route('/u', bioPublicRoutes);
  app.route('/r', trackingRoutes);

  app.route('/api/auth', authRoutes);
  app.route('/api/ig', igAccountRoutes);
  app.route('/api/rules', ruleRoutes);
  app.route('/api/scheduler', schedulerRoutes);
  app.route('/api/bio', bioApiRoutes);
  app.route('/api/analytics', analyticsRoutes);
  app.route('/api/billing', billingRoutes);

  // Root-level /@username and /@username/click/:linkId routes (after explicit routes).
  app.route('/', bioAtRoutes);

  app.onError((err, c) => {
    console.error('Unhandled API Error:', err);
    return c.json({ error: 'Internal server error' }, 500);
  });

  return app;
}
