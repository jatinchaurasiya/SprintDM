import { Hono } from 'hono';
import { eq, and, or } from 'drizzle-orm';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { zValidator } from '@hono/zod-validator';
import {
  PLAN_POLICIES,
  registerEmailSchema,
  loginEmailSchema,
} from '@sprintdm/shared';
import type { HonoVariables } from '../adapters/types.js';
import { users, igAccounts, monthlyUsage } from '../db/schema.js';
import {
  hashPassword,
  passwordHashNeedsRehash,
  verifyPassword,
} from '../lib/crypto.js';
import {
  countFailedLogins,
  countIpAttempts,
  getClientIp,
  hashIp,
  recordAuthAttempt,
} from '../lib/rate-limit.js';
import { signOAuthState, verifyOAuthState } from '../lib/jwt.js';
import { isUniqueConstraintError } from '../lib/db-errors.js';
import {
  SESSION_COOKIE_NAME,
  requireAuth,
  revokeUserSessions,
  setSessionCookie,
  clearSessionCookie,
  verifyActiveSession,
} from '../lib/session.js';

export const authRoutes = new Hono<{ Variables: HonoVariables }>();

const GOOGLE_NONCE_COOKIE = 'sprintdm_google_nonce';

authRoutes.get('/me', requireAuth, async (c) => {
  const userId = c.get('userId')!;
  const db = c.get('db');

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!user) {
    return c.json({ error: 'User not found' }, 404);
  }

  const accounts = await db
    .select({
      id: igAccounts.id,
      igUserId: igAccounts.igUserId,
      username: igAccounts.username,
      profilePicUrl: igAccounts.profilePicUrl,
      accountType: igAccounts.accountType,
      tokenExpiresAt: igAccounts.tokenExpiresAt,
      isActive: igAccounts.isActive,
    })
    .from(igAccounts)
    .where(eq(igAccounts.userId, userId));

  const monthKey = new Date().toISOString().slice(0, 7);
  const [usage] = await db
    .select()
    .from(monthlyUsage)
    .where(
      and(eq(monthlyUsage.userId, userId), eq(monthlyUsage.monthKey, monthKey)),
    )
    .limit(1);

  return c.json({
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      plan: user.plan,
      upgradedAt: user.upgradedAt,
    },
    limits: PLAN_POLICIES[user.plan],
    monthlyUsage: {
      monthKey,
      dmsSent: usage?.dmsSent ?? 0,
      postsScheduled: usage?.postsScheduled ?? 0,
    },
    igAccounts: accounts.map((a) => ({
      ...a,
      isActive: a.isActive === 1,
    })),
  });
});

authRoutes.post(
  '/register',
  zValidator('json', registerEmailSchema),
  async (c) => {
    const input = c.req.valid('json');
    const db = c.get('db');
    const ipHash = await hashIp(getClientIp(c));

    if ((await countIpAttempts(db, ipHash, 3600_000)) >= 20) {
      return c.json({ error: 'Too many sign-up attempts. Try again later.' }, 429);
    }

    const [existing] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, input.email))
      .limit(1);

    if (existing) {
      await recordAuthAttempt(db, { email: input.email, ipHash, success: false });
      return c.json({ error: 'An account with this email already exists' }, 409);
    }

    const now = Date.now();
    const userId = crypto.randomUUID();
    const passwordHash = await hashPassword(input.password);

    try {
      await db.insert(users).values({
        id: userId,
        email: input.email,
        name: input.name,
        passwordHash,
        authProvider: 'email',
        plan: 'free',
        createdAt: now,
        updatedAt: now,
      });
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        await recordAuthAttempt(db, { email: input.email, ipHash, success: false });
        return c.json({ error: 'An account with this email already exists' }, 409);
      }
      throw err;
    }

    await recordAuthAttempt(db, { email: input.email, ipHash, success: true });
    await setSessionCookie(c, userId, 0);
    return c.json({ ok: true, userId }, 201);
  },
);

authRoutes.post('/login', zValidator('json', loginEmailSchema), async (c) => {
  const input = c.req.valid('json');
  const db = c.get('db');
  const ipHash = await hashIp(getClientIp(c));

  if ((await countFailedLogins(db, input.email, ipHash, 15 * 60_000)) >= 10) {
    return c.json({ error: 'Too many failed attempts. Try again later.' }, 429);
  }

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, input.email))
    .limit(1);

  if (!user || !user.passwordHash) {
    await recordAuthAttempt(db, { email: input.email, ipHash, success: false });
    return c.json({ error: 'Invalid email or password' }, 401);
  }

  const valid = await verifyPassword(input.password, user.passwordHash);
  if (!valid) {
    await recordAuthAttempt(db, { email: input.email, ipHash, success: false });
    return c.json({ error: 'Invalid email or password' }, 401);
  }

  await recordAuthAttempt(db, { email: input.email, ipHash, success: true });

  // Opportunistically upgrade legacy low-iteration password hashes.
  if (passwordHashNeedsRehash(user.passwordHash)) {
    try {
      const upgraded = await hashPassword(input.password);
      await db
        .update(users)
        .set({ passwordHash: upgraded, updatedAt: Date.now() })
        .where(eq(users.id, user.id));
    } catch {
      // Rehash is best-effort; login itself already succeeded.
    }
  }

  await setSessionCookie(c, user.id, user.tokenVersion);
  return c.json({ ok: true, userId: user.id });
});

authRoutes.get('/google', async (c) => {
  const config = c.get('config');
  if (!config.googleClientId || !config.googleClientSecret) {
    return c.redirect(
      `${config.appUrl}/login?error=${encodeURIComponent(
        'Google Sign-In is not configured yet. Please sign in with Email or Instagram.',
      )}`,
    );
  }

  const nonce = crypto.randomUUID();
  const state = await signOAuthState(
    nonce,
    null,
    config.jwtSecret,
    600,
    'google_oauth_state',
  );

  const isHttps = config.apiUrl.startsWith('https://');
  setCookie(c, GOOGLE_NONCE_COOKIE, nonce, {
    httpOnly: true,
    secure: isHttps,
    sameSite: 'Lax',
    path: '/',
    maxAge: 600,
  });

  const params = new URLSearchParams({
    client_id: config.googleClientId,
    redirect_uri: config.googleRedirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    prompt: 'select_account',
    state,
  });

  return c.redirect(
    `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
  );
});

authRoutes.get('/google/callback', async (c) => {
  const config = c.get('config');
  const code = c.req.query('code');
  const state = c.req.query('state');
  const errorParam = c.req.query('error');

  if (errorParam || !code || !state) {
    return c.redirect(
      `${config.appUrl}/login?error=${encodeURIComponent(errorParam ?? 'google_oauth_cancelled')}`,
    );
  }

  const parsedState = await verifyOAuthState(
    state,
    config.jwtSecret,
    'google_oauth_state',
  );
  const cookieNonce = getCookie(c, GOOGLE_NONCE_COOKIE);
  deleteCookie(c, GOOGLE_NONCE_COOKIE, { path: '/' });

  if (!parsedState || !cookieNonce || cookieNonce !== parsedState.nonce) {
    return c.redirect(`${config.appUrl}/login?error=invalid_google_state`);
  }

  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: config.googleClientId,
        client_secret: config.googleClientSecret,
        redirect_uri: config.googleRedirectUri,
        grant_type: 'authorization_code',
      }).toString(),
    });

    if (!tokenRes.ok) {
      throw new Error('Google token exchange failed');
    }
    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenData.access_token) {
      throw new Error('Google returned no access_token');
    }

    const userInfoRes = await fetch(
      'https://openidconnect.googleapis.com/v1/userinfo',
      {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      },
    );
    if (!userInfoRes.ok) {
      throw new Error('Failed to fetch Google user profile');
    }
    const profile = (await userInfoRes.json()) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
    };

    if (!profile.sub || !profile.email) {
      throw new Error('Google profile missing email');
    }

    const normalizedEmail = profile.email.trim().toLowerCase();
    const db = c.get('db');
    const now = Date.now();

    const [byGoogleId] = await db
      .select()
      .from(users)
      .where(eq(users.googleId, profile.sub))
      .limit(1);

    let existing = byGoogleId;
    if (!existing) {
      const [byEmail] = await db
        .select()
        .from(users)
        .where(eq(users.email, normalizedEmail))
        .limit(1);
      if (byEmail) {
        // Only link to a pre-existing password account when Google has
        // verified ownership of the email — otherwise anyone could
        // pre-register an email and capture the victim's Google login.
        if (profile.email_verified !== true) {
          return c.redirect(
            `${config.appUrl}/login?error=${encodeURIComponent('google_email_not_verified')}`,
          );
        }
        existing = byEmail;
      }
    }

    let userId: string;
    let tokenVersion = 0;
    if (existing) {
      userId = existing.id;
      tokenVersion = existing.tokenVersion;
      if (!existing.googleId) {
        try {
          await db
            .update(users)
            .set({
              googleId: profile.sub,
              name: existing.name ?? profile.name ?? normalizedEmail.split('@')[0],
              updatedAt: now,
            })
            .where(eq(users.id, userId));
        } catch (err) {
          if (!isUniqueConstraintError(err)) throw err;
          // Another concurrent callback already linked this googleId.
          const [linked] = await db
            .select()
            .from(users)
            .where(eq(users.googleId, profile.sub))
            .limit(1);
          if (!linked) throw err;
          userId = linked.id;
          tokenVersion = linked.tokenVersion;
        }
      }
    } else {
      userId = crypto.randomUUID();
      try {
        await db.insert(users).values({
          id: userId,
          email: normalizedEmail,
          name: profile.name ?? normalizedEmail.split('@')[0],
          googleId: profile.sub,
          authProvider: 'google',
          plan: 'free',
          createdAt: now,
          updatedAt: now,
        });
      } catch (err) {
        if (!isUniqueConstraintError(err)) throw err;
        // Handle concurrent callback/register race on email or google_id.
        const [racedByGoogle] = await db
          .select()
          .from(users)
          .where(eq(users.googleId, profile.sub))
          .limit(1);
        if (racedByGoogle) {
          userId = racedByGoogle.id;
          tokenVersion = racedByGoogle.tokenVersion;
        } else {
          const [racedByEmail] = await db
            .select()
            .from(users)
            .where(eq(users.email, normalizedEmail))
            .limit(1);
          if (!racedByEmail || profile.email_verified !== true) {
            return c.redirect(
              `${config.appUrl}/login?error=${encodeURIComponent('google_email_not_verified')}`,
            );
          }
          userId = racedByEmail.id;
          tokenVersion = racedByEmail.tokenVersion;
          if (!racedByEmail.googleId) {
            await db
              .update(users)
              .set({
                googleId: profile.sub,
                name: racedByEmail.name ?? profile.name ?? normalizedEmail.split('@')[0],
                updatedAt: now,
              })
              .where(eq(users.id, userId));
          }
        }
      }
    }

    await setSessionCookie(c, userId, tokenVersion);
    return c.redirect(`${config.appUrl}/dashboard`);
  } catch {
    // Never reflect internal error text into the browser redirect.
    return c.redirect(
      `${config.appUrl}/login?error=${encodeURIComponent('google_login_failed')}`,
    );
  }
});

authRoutes.post('/logout', async (c) => {
  const token = getCookie(c, SESSION_COOKIE_NAME);
  if (token) {
    const payload = await verifyActiveSession(
      c.get('db'),
      token,
      c.get('config').jwtSecret,
    );
    if (payload) {
      await revokeUserSessions(c.get('db'), payload.sub);
    }
  }
  clearSessionCookie(c);
  return c.json({ ok: true });
});

// Local development login shortcut when Meta OAuth credentials are not set locally
authRoutes.post('/dev-login', async (c) => {
  const config = c.get('config');
  if (!config.devLoginEnabled) {
    return c.json({ error: 'Dev login is disabled (set DEV_LOGIN_ENABLED=true locally)' }, 403);
  }
  const db = c.get('db');
  const now = Date.now();
  const devUserId = 'dev-creator-001';
  const [existing] = await db
    .select()
    .from(users)
    .where(eq(users.id, devUserId))
    .limit(1);

  if (!existing) {
    await db.insert(users).values({
      id: devUserId,
      email: 'creator@sprintdm.site',
      name: 'Demo Creator',
      authProvider: 'email',
      plan: 'free',
      createdAt: now,
      updatedAt: now,
    });
  }

  await setSessionCookie(c, devUserId, existing?.tokenVersion ?? 0);
  return c.json({ ok: true, userId: devUserId });
});
