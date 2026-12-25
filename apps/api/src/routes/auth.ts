import { Hono } from 'hono';
import { eq, and, or, inArray, desc } from 'drizzle-orm';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { zValidator } from '@hono/zod-validator';
import {
  PLAN_POLICIES,
  registerEmailSchema,
  loginEmailSchema,
  updateProfileSchema,
  changePasswordSchema,
  deleteAccountSchema,
} from '@sprintdm/shared';
import type { HonoVariables } from '../adapters/types.js';
import {
  users,
  igAccounts,
  monthlyUsage,
  automationRules,
  scheduledPosts,
  capturedLeads,
  linkInBioPages,
  linkInBioLinks,
  dailyAnalytics,
} from '../db/schema.js';
import { deleteEntireUserAccount } from '../services/account-cleanup.js';
import {
  hashPassword,
  passwordHashNeedsRehash,
  verifyPassword,
} from '../lib/crypto.js';
import {
  countFailedLogins,
  countFailedLoginsByEmail,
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
      lastRefreshedAt: igAccounts.lastRefreshedAt,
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
      emailVerified: Boolean(user.emailVerifiedAt),
      hasGoogle: Boolean(user.googleId),
      name: user.name,
      authProvider: user.authProvider,
      hasPassword: Boolean(user.passwordHash),
      plan: user.plan,
      upgradedAt: user.upgradedAt,
      createdAt: user.createdAt,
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

authRoutes.patch(
  '/profile',
  requireAuth,
  zValidator('json', updateProfileSchema),
  async (c) => {
    const userId = c.get('userId')!;
    const input = c.req.valid('json');
    const db = c.get('db');

    const [user] = await db
      .select({
        id: users.id,
        email: users.email,
        name: users.name,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    if (!user) return c.json({ error: 'User not found' }, 404);

    let nextEmail = user.email;
    const isLinkingNewEmail = Boolean(input.email && input.email !== user.email);
    if (isLinkingNewEmail && input.email) {
      if (user.email) {
        return c.json(
          { error: 'Changing an existing sign-in email requires contacting support.' },
          400,
        );
      }
      const [conflict] = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, input.email))
        .limit(1);
      if (conflict) {
        return c.json({ error: 'An account with this email already exists' }, 409);
      }
      nextEmail = input.email;
    }

    try {
      await db
        .update(users)
        .set({
          name: input.name,
          email: nextEmail,
          ...(isLinkingNewEmail ? { emailVerifiedAt: null } : {}),
          updatedAt: Date.now(),
        })
        .where(eq(users.id, userId));
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        return c.json({ error: 'An account with this email already exists' }, 409);
      }
      throw err;
    }

    return c.json({
      ok: true,
      user: { id: userId, name: input.name, email: nextEmail },
    });
  },
);

authRoutes.post(
  '/password',
  requireAuth,
  zValidator('json', changePasswordSchema),
  async (c) => {
    const userId = c.get('userId')!;
    const input = c.req.valid('json');
    const db = c.get('db');
    const ipHash = await hashIp(getClientIp(c));

    const [user] = await db
      .select({
        id: users.id,
        email: users.email,
        passwordHash: users.passwordHash,
        tokenVersion: users.tokenVersion,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    if (!user) return c.json({ error: 'User not found' }, 404);

    if (!user.email) {
      return c.json(
        { error: 'Add an email address in Profile before setting a password.' },
        400,
      );
    }

    if ((await countFailedLogins(db, user.email, ipHash, 15 * 60_000)) >= 10) {
      return c.json(
        { error: 'Too many failed attempts. Try again later.' },
        429,
      );
    }

    if (user.passwordHash) {
      if (!input.currentPassword) {
        return c.json({ error: 'Enter your current password.' }, 400);
      }
      const valid = await verifyPassword(input.currentPassword, user.passwordHash);
      if (!valid) {
        await recordAuthAttempt(db, { email: user.email, ipHash, success: false });
        return c.json({ error: 'Current password is incorrect.' }, 401);
      }
    }

    const nextHash = await hashPassword(input.newPassword);
    const nextTokenVersion = (user.tokenVersion ?? 0) + 1;

    await db
      .update(users)
      .set({
        passwordHash: nextHash,
        tokenVersion: nextTokenVersion,
        updatedAt: Date.now(),
      })
      .where(eq(users.id, userId));

    await recordAuthAttempt(db, { email: user.email, ipHash, success: true });
    // Keep this browser signed in while revoking all other active sessions.
    await setSessionCookie(c, userId, nextTokenVersion);
    return c.json({ ok: true });
  },
);

authRoutes.post('/logout-all', requireAuth, async (c) => {
  const userId = c.get('userId')!;
  await revokeUserSessions(c.get('db'), userId);
  clearSessionCookie(c);
  return c.json({ ok: true });
});

authRoutes.get('/export', requireAuth, async (c) => {
  const userId = c.get('userId')!;
  const db = c.get('db');

  const [user] = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      authProvider: users.authProvider,
      plan: users.plan,
      upgradedAt: users.upgradedAt,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!user) return c.json({ error: 'User not found' }, 404);

  const EXPORT_LIMITS = {
    automationRules: 500,
    scheduledPosts: 1000,
    capturedLeads: 5000,
    dailyAnalytics: 10000,
  } as const;

  const [accounts, rulesPlus, postsPlus, leadsPlus, pages, analyticsPlus] =
    await Promise.all([
      db
        .select({
          id: igAccounts.id,
          igUserId: igAccounts.igUserId,
          username: igAccounts.username,
          accountType: igAccounts.accountType,
          tokenExpiresAt: igAccounts.tokenExpiresAt,
          isActive: igAccounts.isActive,
          createdAt: igAccounts.createdAt,
        })
        .from(igAccounts)
        .where(eq(igAccounts.userId, userId)),
      db
        .select({
          id: automationRules.id,
          igAccountId: automationRules.igAccountId,
          name: automationRules.name,
          triggerType: automationRules.triggerType,
          targetScope: automationRules.targetScope,
          mediaId: automationRules.mediaId,
          matchType: automationRules.matchType,
          keywordsJson: automationRules.keywordsJson,
          publicRepliesJson: automationRules.publicRepliesJson,
          dmText: automationRules.dmText,
          dmButtonsJson: automationRules.dmButtonsJson,
          captureEmail: automationRules.captureEmail,
          requireFollowGate: automationRules.requireFollowGate,
          reminderEnabled: automationRules.reminderEnabled,
          isEnabled: automationRules.isEnabled,
          createdAt: automationRules.createdAt,
        })
        .from(automationRules)
        .where(eq(automationRules.userId, userId))
        .orderBy(desc(automationRules.createdAt))
        .limit(EXPORT_LIMITS.automationRules + 1),
      db
        .select({
          id: scheduledPosts.id,
          igAccountId: scheduledPosts.igAccountId,
          mediaType: scheduledPosts.mediaType,
          caption: scheduledPosts.caption,
          scheduledAt: scheduledPosts.scheduledAt,
          status: scheduledPosts.status,
          igMediaId: scheduledPosts.igMediaId,
          createdAt: scheduledPosts.createdAt,
        })
        .from(scheduledPosts)
        .where(eq(scheduledPosts.userId, userId))
        .orderBy(desc(scheduledPosts.scheduledAt))
        .limit(EXPORT_LIMITS.scheduledPosts + 1),
      db
        .select({
          id: capturedLeads.id,
          igAccountId: capturedLeads.igAccountId,
          ruleId: capturedLeads.ruleId,
          username: capturedLeads.username,
          email: capturedLeads.email,
          sourceText: capturedLeads.sourceText,
          createdAt: capturedLeads.createdAt,
        })
        .from(capturedLeads)
        .where(eq(capturedLeads.userId, userId))
        .orderBy(desc(capturedLeads.createdAt))
        .limit(EXPORT_LIMITS.capturedLeads + 1),
      db
        .select({
          id: linkInBioPages.id,
          igAccountId: linkInBioPages.igAccountId,
          slug: linkInBioPages.slug,
          displayName: linkInBioPages.displayName,
          bioText: linkInBioPages.bioText,
          totalViews: linkInBioPages.totalViews,
        })
        .from(linkInBioPages)
        .where(eq(linkInBioPages.userId, userId)),
      db
        .select({
          date: dailyAnalytics.date,
          igAccountId: dailyAnalytics.igAccountId,
          ruleId: dailyAnalytics.ruleId,
          commentsMatched: dailyAnalytics.commentsMatched,
          dmsSent: dailyAnalytics.dmsSent,
          followGatePrompts: dailyAnalytics.followGatePrompts,
          followGatePassed: dailyAnalytics.followGatePassed,
          linkClicks: dailyAnalytics.linkClicks,
        })
        .from(dailyAnalytics)
        .where(eq(dailyAnalytics.userId, userId))
        .orderBy(desc(dailyAnalytics.date))
        .limit(EXPORT_LIMITS.dailyAnalytics + 1),
    ]);

  const rules = rulesPlus.slice(0, EXPORT_LIMITS.automationRules);
  const posts = postsPlus.slice(0, EXPORT_LIMITS.scheduledPosts);
  const leads = leadsPlus.slice(0, EXPORT_LIMITS.capturedLeads);
  const analytics = analyticsPlus.slice(0, EXPORT_LIMITS.dailyAnalytics);

  const pageIds = pages.map((p) => p.id);
  const bioLinks =
    pageIds.length > 0
      ? await db
          .select({
            id: linkInBioLinks.id,
            pageId: linkInBioLinks.pageId,
            title: linkInBioLinks.title,
            url: linkInBioLinks.url,
            clicks: linkInBioLinks.clicks,
            isActive: linkInBioLinks.isActive,
          })
          .from(linkInBioLinks)
          .where(inArray(linkInBioLinks.pageId, pageIds))
      : [];

  const payload = {
    exportedAt: new Date().toISOString(),
    truncated: {
      automationRules: rulesPlus.length > EXPORT_LIMITS.automationRules,
      scheduledPosts: postsPlus.length > EXPORT_LIMITS.scheduledPosts,
      capturedLeads: leadsPlus.length > EXPORT_LIMITS.capturedLeads,
      dailyAnalytics: analyticsPlus.length > EXPORT_LIMITS.dailyAnalytics,
    },
    user,
    igAccounts: accounts.map((a) => ({ ...a, isActive: a.isActive === 1 })),
    automationRules: rules,
    scheduledPosts: posts,
    capturedLeads: leads,
    linkInBioPages: pages,
    linkInBioLinks: bioLinks,
    dailyAnalytics: analytics,
  };

  c.header('Content-Disposition', 'attachment; filename="sprintdm-data-export.json"');
  c.header('Cache-Control', 'no-store');
  return c.json(payload);
});

authRoutes.delete(
  '/account',
  requireAuth,
  zValidator('json', deleteAccountSchema),
  async (c) => {
    const userId = c.get('userId')!;
    const deleted = await deleteEntireUserAccount(
      c.get('db'),
      c.get('config'),
      c.get('adapters'),
      userId,
    );
    clearSessionCookie(c);
    if (!deleted) {
      return c.json({ error: 'Account not found' }, 404);
    }
    return c.json({ ok: true });
  },
);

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
        emailVerifiedAt: null,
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

  if (
    (await countFailedLogins(db, input.email, ipHash, 15 * 60_000)) >= 10 ||
    (await countFailedLoginsByEmail(db, input.email, 15 * 60_000)) >= 30
  ) {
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

  let linkUserId: string | null = null;
  if (c.req.query('mode') === 'link') {
    const token = getCookie(c, SESSION_COOKIE_NAME);
    const session = await verifyActiveSession(
      c.get('db'),
      token,
      config.jwtSecret,
    );
    if (!session) {
      return c.redirect(`${config.appUrl}/login?error=session_expired`);
    }
    linkUserId = session.sub;
  }

  const nonce = crypto.randomUUID();
  const state = await signOAuthState(
    nonce,
    linkUserId,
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
      signal: AbortSignal.timeout(15_000),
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
        signal: AbortSignal.timeout(15_000),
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

    // Explicit authenticated account-linking flow initiated from Settings
    if (parsedState.userId) {
      if (profile.email_verified !== true) {
        return c.redirect(
          `${config.appUrl}/settings?error=${encodeURIComponent('google_email_not_verified')}`,
        );
      }

      const [currentUser] = await db
        .select()
        .from(users)
        .where(eq(users.id, parsedState.userId))
        .limit(1);
      if (!currentUser) {
        return c.redirect(`${config.appUrl}/login?error=session_expired`);
      }

      const [linkedOwner] = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.googleId, profile.sub))
        .limit(1);
      if (linkedOwner && linkedOwner.id !== currentUser.id) {
        return c.redirect(
          `${config.appUrl}/settings?error=${encodeURIComponent('google_already_linked')}`,
        );
      }

      if (currentUser.email && currentUser.email !== normalizedEmail) {
        return c.redirect(
          `${config.appUrl}/settings?error=${encodeURIComponent('google_email_mismatch')}`,
        );
      }

      try {
        await db
          .update(users)
          .set({
            googleId: profile.sub,
            email: currentUser.email ?? normalizedEmail,
            emailVerifiedAt: now,
            name: currentUser.name ?? profile.name ?? normalizedEmail.split('@')[0],
            updatedAt: now,
          })
          .where(eq(users.id, currentUser.id));
      } catch (err) {
        if (isUniqueConstraintError(err)) {
          return c.redirect(
            `${config.appUrl}/settings?error=${encodeURIComponent('google_already_linked')}`,
          );
        }
        throw err;
      }

      await setSessionCookie(c, currentUser.id, currentUser.tokenVersion);
      return c.redirect(`${config.appUrl}/settings?google=linked`);
    }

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
        // Only link to a pre-existing account when BOTH Google has verified
        // ownership of the email AND the local account's email was previously
        // verified — otherwise an attacker could pre-register or attach a
        // victim's email via email/profile and retain password takeover after
        // the victim later signs in with Google.
        if (profile.email_verified !== true) {
          return c.redirect(
            `${config.appUrl}/login?error=${encodeURIComponent('google_email_not_verified')}`,
          );
        }
        if (!byEmail.emailVerifiedAt) {
          return c.redirect(
            `${config.appUrl}/login?error=${encodeURIComponent('google_email_conflict_unverified')}`,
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
      } else if (
        !existing.emailVerifiedAt &&
        profile.email_verified === true &&
        existing.email === normalizedEmail
      ) {
        await db
          .update(users)
          .set({ emailVerifiedAt: now, updatedAt: now })
          .where(eq(users.id, userId));
      }
    } else {
      userId = crypto.randomUUID();
      try {
        await db.insert(users).values({
          id: userId,
          email: normalizedEmail,
          emailVerifiedAt: profile.email_verified === true ? now : null,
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
          if (!racedByEmail.emailVerifiedAt) {
            return c.redirect(
              `${config.appUrl}/login?error=${encodeURIComponent('google_email_conflict_unverified')}`,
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
