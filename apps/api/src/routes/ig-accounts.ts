import { Hono } from 'hono';
import { eq, and } from 'drizzle-orm';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import type { HonoVariables } from '../adapters/types.js';
import { igAccounts } from '../db/schema.js';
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
  buildInstagramAuthUrl,
  completeInstagramOAuth,
} from '../services/meta-oauth.js';
import {
  fetchCreatorMedia,
  resolveGraphBaseUrl,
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
    const rawMsg = err instanceof Error ? err.message : 'oauth_failed';
    const msg = rawMsg
      .replace(/https?:\/\/\S+/g, (u) => {
        try {
          const parsed = new URL(u);
          return `${parsed.origin}${parsed.pathname}`;
        } catch {
          return '[redacted-url]';
        }
      })
      .slice(0, 240);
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

  try {
    await deleteInstagramAccountData(db, c.get('config'), c.get('adapters'), acct, {
      unsubscribeMeta: true,
      blockIfPublishing: true,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to disconnect account';
    if (msg.includes('currently publishing')) {
      return c.json({ error: msg }, 409);
    }
    throw err;
  }
  return c.json({ ok: true });
});
