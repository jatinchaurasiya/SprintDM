import { Hono } from 'hono';
import { eq, and, or, desc } from 'drizzle-orm';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import type { HonoVariables } from '../adapters/types.js';
import {
  igAccounts,
  automationRules,
  recentActivityLogs,
  webhookEvents,
} from '../db/schema.js';
import { decryptSecret } from '../lib/crypto.js';
import { signOAuthState, verifyOAuthState } from '../lib/jwt.js';
import {
  requireAuth,
  SESSION_COOKIE_NAME,
  setSessionCookie,
  verifyActiveSession,
} from '../lib/session.js';
import { deleteInstagramAccountData } from '../services/account-cleanup.js';
import {
  invalidateAccountCache,
  syncRecentCommentsForAccount,
} from '../services/automation.js';
import {
  buildInstagramAuthUrl,
  completeInstagramOAuth,
} from '../services/meta-oauth.js';
import {
  fetchAccountWebhookSubscriptions,
  fetchCreatorMedia,
  fetchInstagramProfile,
  MetaApiError,
  resolveGraphBaseUrl,
  subscribeAccountWebhooks,
} from '../services/meta-graph.js';

export const igAccountRoutes = new Hono<{ Variables: HonoVariables }>();

const OAUTH_NONCE_COOKIE = 'sprintdm_oauth_nonce';

igAccountRoutes.get('/connect', async (c) => {
  const config = c.get('config');
  if (config.metaLoginConfigId) {
    if (!config.metaAppId || !config.metaAppSecret) {
      return c.json(
        { error: 'META_APP_ID and META_APP_SECRET are required for Unified Login.' },
        500,
      );
    }
  } else if (!config.instagramAppId || !config.instagramAppSecret) {
    return c.json(
      {
        error:
          'INSTAGRAM_APP_ID and INSTAGRAM_APP_SECRET (or META_LOGIN_CONFIG_ID for Unified Login) must be configured.',
      },
      500,
    );
  }

  // Optional existing user session so creators can link a 2nd/3rd account
  const token = getCookie(c, SESSION_COOKIE_NAME);
  const session = await verifyActiveSession(c.get('db'), token, config.jwtSecret);

  const nonce = crypto.randomUUID();
  const signedState = await signOAuthState(
    nonce,
    session?.sub ?? null,
    config.jwtSecret,
    600,
  );

  const isHttps = config.apiUrl.startsWith('https://');
  setCookie(c, OAUTH_NONCE_COOKIE, nonce, {
    httpOnly: true,
    secure: isHttps,
    sameSite: 'Lax',
    path: '/',
    maxAge: 600,
  });

  const forceReauth = c.req.query('force') === '1';
  return c.redirect(buildInstagramAuthUrl(config, signedState, { forceReauth }));
});

igAccountRoutes.get('/callback', async (c) => {
  const config = c.get('config');
  const code = c.req.query('code');
  const state = c.req.query('state');
  const errorParam = c.req.query('error');
  const errorDesc =
    c.req.query('error_description') ?? c.req.query('error_reason');

  if (errorParam || !code || !state) {
    const reason = errorDesc || errorParam || 'oauth_cancelled';
    return c.redirect(
      `${config.appUrl}/login?error=${encodeURIComponent(reason)}`,
    );
  }

  const parsedState = await verifyOAuthState(state, config.jwtSecret);
  const cookieNonce = getCookie(c, OAUTH_NONCE_COOKIE);
  deleteCookie(c, OAUTH_NONCE_COOKIE, { path: '/' });

  if (!parsedState || !cookieNonce || cookieNonce !== parsedState.nonce) {
    return c.redirect(`${config.appUrl}/login?error=invalid_state`);
  }

  try {
    const result = await completeInstagramOAuth(
      c.get('db'),
      config,
      c.get('adapters'),
      code,
      parsedState.userId ?? undefined,
    );
    await setSessionCookie(c, result.userId);
    return c.redirect(
      `${config.appUrl}/dashboard?connected=${encodeURIComponent(result.username)}`,
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'oauth_failed';
    const targetPath = parsedState.userId ? '/dashboard' : '/login';
    return c.redirect(
      `${config.appUrl}${targetPath}?error=${encodeURIComponent(msg)}`,
    );
  }
});

igAccountRoutes.get('/accounts/:id/media', requireAuth, async (c) => {
  const userId = c.get('userId')!;
  const accountId = c.req.param('id');
  const config = c.get('config');

  const [acct] = await c
    .get('db')
    .select()
    .from(igAccounts)
    .where(and(eq(igAccounts.id, accountId), eq(igAccounts.userId, userId)))
    .limit(1);

  if (!acct) return c.json({ error: 'Account not found' }, 404);

  const token = await decryptSecret(
    acct.accessTokenEncrypted,
    config.tokenEncryptionKey,
  );
  const media = await fetchCreatorMedia(
    acct.igUserId,
    token,
    25,
    config.metaGraphVersion,
    resolveGraphBaseUrl(config, acct.tokenMode),
  );
  return c.json({ media });
});

igAccountRoutes.get('/accounts/:id/diagnostics', requireAuth, async (c) => {
  const userId = c.get('userId')!;
  const accountId = c.req.param('id');
  const db = c.get('db');
  const config = c.get('config');

  const [acct] = await db
    .select()
    .from(igAccounts)
    .where(and(eq(igAccounts.id, accountId), eq(igAccounts.userId, userId)))
    .limit(1);

  if (!acct) return c.json({ error: 'Account not found' }, 404);

  const graphBaseUrl = resolveGraphBaseUrl(config, acct.tokenMode);
  let token = '';
  let tokenDecryptError: string | null = null;
  try {
    token = await decryptSecret(
      acct.accessTokenEncrypted,
      config.tokenEncryptionKey,
    );
  } catch (err) {
    tokenDecryptError = err instanceof Error ? err.message : 'Failed to decrypt token';
  }

  let metaProfile: {
    ok: boolean;
    id?: string;
    userId?: string;
    username?: string;
    accountType?: string;
    error?: string;
  } = { ok: false, error: tokenDecryptError ?? 'Not checked' };

  let webhookSubscription: {
    ok: boolean;
    apps: Array<{ id?: string; subscribedFields: string[] }>;
    hasComments: boolean;
    hasMessages: boolean;
    hasPostbacks: boolean;
    error?: string;
  } = {
    ok: false,
    apps: [],
    hasComments: false,
    hasMessages: false,
    hasPostbacks: false,
    error: tokenDecryptError ?? undefined,
  };

  let resolvedAppScopedId = acct.igAppScopedId;

  if (token) {
    try {
      const profile = await fetchInstagramProfile(
        token,
        config.metaGraphVersion,
        graphBaseUrl,
      );
      metaProfile = {
        ok: true,
        id: profile.id,
        userId: profile.user_id,
        username: profile.username,
        accountType: profile.account_type,
      };
      if (profile.id && !acct.igAppScopedId) {
        resolvedAppScopedId = String(profile.id);
        await db
          .update(igAccounts)
          .set({ igAppScopedId: resolvedAppScopedId })
          .where(eq(igAccounts.id, acct.id));
        await invalidateAccountCache(
          c.get('adapters'),
          acct.igUserId,
          resolvedAppScopedId,
        );
      }
    } catch (err) {
      if (err instanceof MetaApiError && err.isTokenInvalid) {
        await db
          .update(igAccounts)
          .set({ isActive: 0 })
          .where(eq(igAccounts.id, acct.id));
        await invalidateAccountCache(
          c.get('adapters'),
          acct.igUserId,
          resolvedAppScopedId,
        );
      }
      metaProfile = {
        ok: false,
        error: err instanceof Error ? err.message : 'Profile check failed',
      };
    }

    try {
      const apps = await fetchAccountWebhookSubscriptions(
        acct.igUserId,
        token,
        config.metaGraphVersion,
        graphBaseUrl,
      );
      const normalized = apps.map((a) => ({
        id: a.id,
        subscribedFields: a.subscribed_fields ?? [],
      }));
      const allFields = new Set(normalized.flatMap((a) => a.subscribedFields));
      webhookSubscription = {
        ok: true,
        apps: normalized,
        hasComments: allFields.has('comments'),
        hasMessages: allFields.has('messages'),
        hasPostbacks: allFields.has('messaging_postbacks'),
      };
    } catch (err) {
      webhookSubscription = {
        ok: false,
        apps: [],
        hasComments: false,
        hasMessages: false,
        hasPostbacks: false,
        error: err instanceof Error ? err.message : 'Subscription check failed',
      };
    }
  }

  const [enabledRules, recentLogs, recentWebhooks] = await Promise.all([
    db
      .select({ id: automationRules.id, triggerType: automationRules.triggerType })
      .from(automationRules)
      .where(
        and(
          eq(automationRules.igAccountId, acct.id),
          eq(automationRules.isEnabled, 1),
        ),
      ),
    db
      .select({
        id: recentActivityLogs.id,
        eventType: recentActivityLogs.eventType,
        commenterUsername: recentActivityLogs.commenterUsername,
        triggerText: recentActivityLogs.triggerText,
        status: recentActivityLogs.status,
        errorDetail: recentActivityLogs.errorDetail,
        createdAt: recentActivityLogs.createdAt,
      })
      .from(recentActivityLogs)
      .where(eq(recentActivityLogs.igAccountId, acct.id))
      .orderBy(desc(recentActivityLogs.createdAt))
      .limit(10),
    db
      .select({
        id: webhookEvents.id,
        igUserId: webhookEvents.igUserId,
        eventKind: webhookEvents.eventKind,
        outcome: webhookEvents.outcome,
        detail: webhookEvents.detail,
        createdAt: webhookEvents.createdAt,
      })
      .from(webhookEvents)
      .where(
        or(
          eq(webhookEvents.igUserId, acct.igUserId),
          ...(resolvedAppScopedId
            ? [eq(webhookEvents.igUserId, resolvedAppScopedId)]
            : []),
          eq(webhookEvents.eventKind, 'signature'),
        ),
      )
      .orderBy(desc(webhookEvents.createdAt))
      .limit(15),
  ]);

  return c.json({
    account: {
      id: acct.id,
      username: acct.username,
      igUserId: acct.igUserId,
      igAppScopedId: resolvedAppScopedId,
      tokenMode: acct.tokenMode,
      isActive: acct.isActive === 1,
      tokenExpiresAt: acct.tokenExpiresAt,
    },
    metaProfile,
    webhookSubscription,
    rulesSummary: {
      totalEnabled: enabledRules.length,
      commentRules: enabledRules.filter((r) => r.triggerType === 'comment').length,
    },
    recentWebhooks,
    recentLogs,
  });
});

igAccountRoutes.post('/accounts/:id/resubscribe', requireAuth, async (c) => {
  const userId = c.get('userId')!;
  const accountId = c.req.param('id');
  const db = c.get('db');
  const config = c.get('config');

  const [acct] = await db
    .select()
    .from(igAccounts)
    .where(and(eq(igAccounts.id, accountId), eq(igAccounts.userId, userId)))
    .limit(1);

  if (!acct) return c.json({ error: 'Account not found' }, 404);
  if (acct.isActive !== 1) {
    return c.json(
      { error: 'Instagram account is inactive. Please reconnect Instagram.' },
      400,
    );
  }

  const token = await decryptSecret(
    acct.accessTokenEncrypted,
    config.tokenEncryptionKey,
  );
  const graphBaseUrl = resolveGraphBaseUrl(config, acct.tokenMode);

  try {
    const subResult = await subscribeAccountWebhooks(
      acct.igUserId,
      token,
      config.metaGraphVersion,
      graphBaseUrl,
    );
    await invalidateAccountCache(
      c.get('adapters'),
      acct.igUserId,
      acct.igAppScopedId,
    );
    return c.json({ ok: true, subscribedFields: subResult.subscribedFields });
  } catch (err) {
    if (err instanceof MetaApiError && err.isTokenInvalid) {
      await db
        .update(igAccounts)
        .set({ isActive: 0 })
        .where(eq(igAccounts.id, acct.id));
      await invalidateAccountCache(
        c.get('adapters'),
        acct.igUserId,
        acct.igAppScopedId,
      );
      return c.json(
        { error: 'Instagram token expired. Please reconnect your Instagram account.' },
        400,
      );
    }
    return c.json(
      {
        error:
          err instanceof Error ? err.message : 'Failed to subscribe webhooks',
      },
      400,
    );
  }
});

igAccountRoutes.post('/accounts/:id/sync-comments', requireAuth, async (c) => {
  const userId = c.get('userId')!;
  const accountId = c.req.param('id');
  const db = c.get('db');
  const config = c.get('config');

  const [acct] = await db
    .select()
    .from(igAccounts)
    .where(and(eq(igAccounts.id, accountId), eq(igAccounts.userId, userId)))
    .limit(1);

  if (!acct) return c.json({ error: 'Account not found' }, 404);

  const summary = await syncRecentCommentsForAccount(
    db,
    config,
    c.get('adapters'),
    acct,
  );
  return c.json(summary);
});

igAccountRoutes.delete('/accounts/:id', requireAuth, async (c) => {
  const userId = c.get('userId')!;
  const accountId = c.req.param('id');
  const db = c.get('db');

  const [acct] = await db
    .select()
    .from(igAccounts)
    .where(and(eq(igAccounts.id, accountId), eq(igAccounts.userId, userId)))
    .limit(1);
  if (!acct) return c.json({ error: 'Account not found' }, 404);

  await deleteInstagramAccountData(db, c.get('config'), c.get('adapters'), acct, {
    unsubscribeMeta: true,
  });
  return c.json({ ok: true });
});
