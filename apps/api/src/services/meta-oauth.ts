import { eq, lt, and, asc, ne, sql } from 'drizzle-orm';
import {
  META_OAUTH_SCOPES,
  PLAN_POLICIES,
  TOKEN_REFRESH_THRESHOLD_MS,
  EVENT_DEDUP_RETENTION_MS,
  ACTIVITY_LOG_RETENTION_MS,
} from '@sprintdm/shared';
import type { AppConfig, RuntimeAdapters } from '../adapters/types.js';
import type { AppDb } from '../db/index.js';
import {
  users,
  igAccounts,
  automationDeliveries,
  automationRules,
  capturedLeads,
  emailCaptureSessions,
  jobQueue,
  pendingUploads,
  scheduledPosts,
  linkInBioPages,
  dailyAnalytics,
  processedEvents,
  recentActivityLogs,
  rateCounters,
  authAttempts,
  webhookEvents,
} from '../db/schema.js';
import { decryptSecret, encryptSecret } from '../lib/crypto.js';
import { deleteR2Objects } from '../lib/r2.js';
import {
  resolveGraphBaseUrl,
  subscribeAccountWebhooks,
} from './meta-graph.js';
import { parseR2Keys } from './scheduler-links.js';

function fetchWithTimeout(
  url: string,
  init?: RequestInit,
  timeoutMs = 20_000,
): Promise<Response> {
  const headers = new Headers(init?.headers);
  if (!headers.has('Accept')) headers.set('Accept', 'application/json');
  if (!headers.has('User-Agent')) {
    headers.set('User-Agent', 'SprintDM/1.0 (+https://sprintdm.site)');
  }
  return fetch(url, {
    ...init,
    headers,
    signal: init?.signal ?? AbortSignal.timeout(timeoutMs),
  });
}

function redactUrlForLog(rawUrl: string): string {
  if (!rawUrl) return '';
  try {
    const parsed = new URL(rawUrl);
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    const qIdx = rawUrl.indexOf('?');
    return qIdx >= 0 ? rawUrl.slice(0, qIdx) : rawUrl.slice(0, 120);
  }
}

async function fetchOAuthJson<T>(
  url: string,
  init: RequestInit | undefined,
  stepLabel: string,
): Promise<T> {
  const res = await fetchWithTimeout(url, init);
  if (res.status >= 300 && res.status < 400) {
    const location = res.headers.get('location') ?? '';
    console.error(
      `[oauth] Unexpected redirect (${res.status}) during ${stepLabel} -> ${redactUrlForLog(location)}`,
    );
    throw new Error(
      `Instagram redirected unexpectedly during ${stepLabel} (HTTP ${res.status}). Please try signing in again.`,
    );
  }

  const rawText = await res.text();
  const contentType = res.headers.get('content-type') ?? '';
  let parsed: unknown = null;
  let parseErr: unknown = null;
  try {
    parsed = rawText ? JSON.parse(rawText) : {};
  } catch (err) {
    parseErr = err;
  }

  if (!res.ok) {
    const errObj =
      parsed && typeof parsed === 'object'
        ? (parsed as {
            error_message?: string;
            error_description?: string;
            error?: { message?: string } | string;
          })
        : null;
    const detail =
      errObj?.error_message ||
      errObj?.error_description ||
      (typeof errObj?.error === 'string'
        ? errObj.error
        : errObj?.error?.message) ||
      `HTTP ${res.status} (${contentType || 'unknown content-type'})`;
    throw new Error(`${stepLabel} failed: ${detail.slice(0, 200)}`);
  }

  if (parseErr || parsed === null || typeof parsed !== 'object') {
    const looksHtml = /^\s*</.test(rawText);
    console.error(
      `[oauth] Non-JSON response on ${stepLabel}: status=${res.status} contentType=${contentType} finalUrl=${redactUrlForLog(res.url)} looksHtml=${looksHtml} bodyLength=${rawText.length}`,
    );
    throw new Error(
      looksHtml
        ? `Instagram returned an HTML page instead of JSON during ${stepLabel} (HTTP ${res.status}). Please retry connecting your account.`
        : `Instagram returned invalid data during ${stepLabel}. Please retry connecting your account.`,
    );
  }

  return parsed as T;
}

export function buildInstagramAuthUrl(
  config: AppConfig,
  state: string,
  opts?: { forceReauth?: boolean },
): string {
  // Mode 1: Meta Unified Login (Facebook Login for Business with config_id)
  if (config.metaLoginConfigId) {
    const params = new URLSearchParams({
      client_id: config.metaAppId,
      config_id: config.metaLoginConfigId,
      redirect_uri: config.metaOauthRedirectUri,
      response_type: 'code',
      override_default_response_type: 'true',
      state,
    });
    return `https://www.facebook.com/${config.metaGraphVersion}/dialog/oauth?${params.toString()}`;
  }

  // Mode 2: Standalone Instagram API with Instagram Login
  const params = new URLSearchParams({
    client_id: config.instagramAppId,
    redirect_uri: config.metaOauthRedirectUri,
    response_type: 'code',
    scope: META_OAUTH_SCOPES.join(','),
    state,
  });
  if (opts?.forceReauth) {
    params.set('force_reauth', 'true');
  }
  return `https://www.instagram.com/oauth/authorize?${params.toString()}`;
}

interface ResolvedInstagramProfile {
  igScopedUserId: string;
  igAppScopedId: string | null;
  username: string;
  accountType: 'CREATOR' | 'BUSINESS';
  profilePicUrl: string | null;
  accessToken: string;
  expiresAt: number;
}

async function exchangeUnifiedLoginToken(
  config: AppConfig,
  cleanCode: string,
): Promise<ResolvedInstagramProfile> {
  const tokenParams = new URLSearchParams({
    client_id: config.metaAppId,
    client_secret: config.metaAppSecret,
    redirect_uri: config.metaOauthRedirectUri,
    code: cleanCode,
  });

  const tokenRes = await fetchWithTimeout(
    `https://graph.facebook.com/${config.metaGraphVersion}/oauth/access_token?${tokenParams.toString()}`,
  );
  if (!tokenRes.ok) {
    const errJson = (await tokenRes.json().catch(() => null)) as {
      error?: { message?: string };
    } | null;
    const safeMsg =
      errJson?.error?.message?.slice(0, 200) ?? `HTTP ${tokenRes.status}`;
    throw new Error(`Unified Login token exchange failed: ${safeMsg}`);
  }
  const tokenData = (await tokenRes.json()) as {
    access_token?: string;
    expires_in?: number;
  };
  if (!tokenData.access_token) {
    throw new Error('Unified Login token exchange returned no access_token');
  }
  const accessToken = tokenData.access_token;

  // 1. Query assigned Instagram accounts under the Business Integration SUAT
  const authHeaders = { Authorization: `Bearer ${accessToken}` };
  let assignedRes = await fetchWithTimeout(
    `https://graph.facebook.com/${config.metaGraphVersion}/me/assigned_instagram_accounts` +
      `?fields=id,username,profile_picture_url`,
    { headers: authHeaders },
  );
  if (!assignedRes.ok) {
    assignedRes = await fetchWithTimeout(
      `https://graph.facebook.com/${config.metaGraphVersion}/me/assigned_instagram_accounts` +
        `?fields=id,username`,
      { headers: authHeaders },
    );
  }
  let targetId: string | undefined;
  let username: string | undefined;
  let profilePicUrl: string | null = null;

  if (assignedRes.ok) {
    const assignedData = (await assignedRes.json()) as {
      data?: Array<{ id?: string; username?: string; profile_picture_url?: string }>;
    };
    const first = assignedData.data?.[0];
    if (first?.id) {
      targetId = String(first.id);
      username = first.username;
      profilePicUrl = first.profile_picture_url ?? null;
    }
  }

  // 2. Fallback: inspect debug_token granular_scopes target_ids if assigned_instagram_accounts is empty
  if (!targetId) {
    const appAccessToken = `${config.metaAppId}|${config.metaAppSecret}`;
    const debugRes = await fetchWithTimeout(
      `https://graph.facebook.com/${config.metaGraphVersion}/debug_token` +
        `?input_token=${encodeURIComponent(accessToken)}`,
      { headers: { Authorization: `Bearer ${appAccessToken}` } },
    );
    if (debugRes.ok) {
      const debugJson = (await debugRes.json()) as {
        data?: {
          granular_scopes?: Array<{ scope?: string; target_ids?: string[] }>;
        };
      };
      const scopesWithTargets = (
        debugJson.data?.granular_scopes ?? []
      ).filter((s) => s.target_ids && s.target_ids.length > 0);
      const scopedTarget = (
        scopesWithTargets.find((s) =>
          s.scope?.toLowerCase().includes('instagram'),
        ) ?? scopesWithTargets[0]
      )?.target_ids?.[0];
      if (scopedTarget) {
        targetId = String(scopedTarget);
      }
    }
  }

  if (!targetId) {
    throw new Error(
      'No Instagram account was selected or assigned during Unified Login. Please select your Instagram account in the Meta popup.',
    );
  }

  if (!username) {
    let profileRes = await fetchWithTimeout(
      `https://graph.facebook.com/${config.metaGraphVersion}/${encodeURIComponent(targetId)}` +
        `?fields=id,username,profile_picture_url`,
      { headers: authHeaders },
    );
    if (!profileRes.ok) {
      profileRes = await fetchWithTimeout(
        `https://graph.facebook.com/${config.metaGraphVersion}/${encodeURIComponent(targetId)}` +
          `?fields=id,username`,
        { headers: authHeaders },
      );
    }
    if (profileRes.ok) {
      const profile = (await profileRes.json()) as {
        username?: string;
        profile_picture_url?: string;
      };
      username = profile.username;
      profilePicUrl = profile.profile_picture_url ?? profilePicUrl;
    }
  }

  // SUAT tokens are long-lived/non-expiring; default refresh horizon 10 years if expires_in omitted
  const expiresAt = Date.now() + (tokenData.expires_in ?? 3650 * 86400) * 1000;

  return {
    igScopedUserId: targetId,
    igAppScopedId: null,
    username: username ?? `ig_${targetId.slice(-6)}`,
    accountType: 'CREATOR',
    profilePicUrl,
    accessToken,
    expiresAt,
  };
}

async function exchangeStandaloneInstagramToken(
  config: AppConfig,
  cleanCode: string,
): Promise<ResolvedInstagramProfile> {
  // 1. Short-lived token (uses Instagram App ID & Instagram App Secret)
  const form = new URLSearchParams({
    client_id: config.instagramAppId,
    client_secret: config.instagramAppSecret,
    grant_type: 'authorization_code',
    redirect_uri: config.metaOauthRedirectUri,
    code: cleanCode,
  });

  const shortRaw = await fetchOAuthJson<{
    access_token?: string;
    data?: Array<{ access_token?: string }>;
  }>(
    'https://api.instagram.com/oauth/access_token',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
      redirect: 'manual',
    },
    'Instagram short-lived token exchange',
  );
  const shortToken = shortRaw.access_token ?? shortRaw.data?.[0]?.access_token;
  if (!shortToken) {
    throw new Error('Instagram short-lived token exchange returned no access_token');
  }

  // 2. Long-lived 60-day token (uses Instagram App Secret)
  const longUrl =
    `https://graph.instagram.com/access_token` +
    `?grant_type=ig_exchange_token` +
    `&client_secret=${encodeURIComponent(config.instagramAppSecret)}` +
    `&access_token=${encodeURIComponent(shortToken)}`;
  const longData = await fetchOAuthJson<{
    access_token: string;
    expires_in?: number;
  }>(longUrl, { redirect: 'manual' }, 'Instagram long-lived token exchange');

  // 3. Fetch profile (both `id` app-scoped and `user_id` professional account ID)
  const meUrl =
    `https://graph.instagram.com/${config.metaGraphVersion}/me` +
    `?fields=id,user_id,username,account_type,profile_picture_url`;
  const meRaw = await fetchOAuthJson<{
    id?: string;
    user_id?: string;
    username?: string;
    account_type?: string;
    profile_picture_url?: string;
    data?: Array<{
      id?: string;
      user_id?: string;
      username?: string;
      account_type?: string;
      profile_picture_url?: string;
    }>;
  }>(
    meUrl,
    {
      redirect: 'manual',
      headers: { Authorization: `Bearer ${longData.access_token}` },
    },
    'Instagram profile fetch',
  );
  const me = meRaw.data?.[0] ?? meRaw;
  const igScopedUserId = String(me.user_id ?? me.id ?? '');
  const igAppScopedId = me.id ? String(me.id) : null;
  if (!igScopedUserId || !me.username) {
    throw new Error('Instagram /me response missing user_id or username');
  }

  return {
    igScopedUserId,
    igAppScopedId,
    username: me.username,
    accountType:
      me.account_type?.toUpperCase() === 'BUSINESS' ? 'BUSINESS' : 'CREATOR',
    profilePicUrl: me.profile_picture_url ?? null,
    accessToken: longData.access_token,
    expiresAt: Date.now() + (longData.expires_in ?? 5184000) * 1000,
  };
}

export async function completeInstagramOAuth(
  db: AppDb,
  config: AppConfig,
  adapters: RuntimeAdapters,
  rawCode: string,
  existingUserId?: string,
): Promise<{ userId: string; igAccountId: string; username: string }> {
  const cleanCode = rawCode.replace(/#_$/, '');

  const tokenMode: 'instagram' | 'unified' = config.metaLoginConfigId
    ? 'unified'
    : 'instagram';
  const profile = config.metaLoginConfigId
    ? await exchangeUnifiedLoginToken(config, cleanCode)
    : await exchangeStandaloneInstagramToken(config, cleanCode);

  const now = Date.now();
  const encryptedToken = await encryptSecret(
    profile.accessToken,
    config.tokenEncryptionKey,
  );

  // Determine user (reconnect existing IG account, attach to logged-in user, or create new user)
  const [existingAccount] = await db
    .select()
    .from(igAccounts)
    .where(eq(igAccounts.igUserId, profile.igScopedUserId))
    .limit(1);

  let userId = existingUserId ?? existingAccount?.userId;
  if (!userId) {
    userId = crypto.randomUUID();
    await db.insert(users).values({
      id: userId,
      name: profile.username,
      plan: 'free',
      createdAt: now,
      updatedAt: now,
    });
  }

  let igAccountId: string;
  if (existingAccount) {
    igAccountId = existingAccount.id;
    const isTransfer = Boolean(
      existingUserId && existingUserId !== existingAccount.userId,
    );

    if (isTransfer) {
      const [recipient] = await db
        .select({ plan: users.plan })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);
      if (!recipient) {
        throw new Error('Target user account not found');
      }
      const recipientPlan = recipient.plan;
      const maxAccounts = PLAN_POLICIES[recipientPlan].maxIgAccounts;

      // Atomic conditional transfer: prevents concurrent transfers from
      // exceeding maxIgAccounts on the recipient workspace.
      const transferred = await db
        .update(igAccounts)
        .set({
          userId,
          igAppScopedId: profile.igAppScopedId,
          username: profile.username,
          profilePicUrl: profile.profilePicUrl,
          accountType: profile.accountType,
          accessTokenEncrypted: encryptedToken,
          tokenMode,
          tokenExpiresAt: profile.expiresAt,
          lastRefreshedAt: now,
          isActive: 1,
        })
        .where(
          and(
            eq(igAccounts.id, existingAccount.id),
            sql`(
              SELECT COUNT(*) FROM ig_accounts
              WHERE user_id = ${userId} AND is_active = 1
            ) < ${maxAccounts}`,
          ),
        )
        .returning({ id: igAccounts.id });

      if (transferred.length === 0) {
        throw new Error(
          `Your ${recipientPlan} plan allows up to ${maxAccounts} Instagram account(s). Upgrade to connect more.`,
        );
      }

      // Atomically transfer ALL child entities owned by the account (including
      // captured leads, email capture sessions, and deliveries) so the previous
      // owner loses all access immediately and no userId drifts.
      if (typeof (db as { batch?: unknown }).batch === 'function') {
        await db.batch([
          db
            .update(automationRules)
            .set({ userId, updatedAt: now })
            .where(eq(automationRules.igAccountId, existingAccount.id)),
          db
            .update(scheduledPosts)
            .set({ userId, updatedAt: now })
            .where(eq(scheduledPosts.igAccountId, existingAccount.id)),
          db
            .update(linkInBioPages)
            .set({ userId, updatedAt: now })
            .where(eq(linkInBioPages.igAccountId, existingAccount.id)),
          db
            .update(dailyAnalytics)
            .set({ userId })
            .where(eq(dailyAnalytics.igAccountId, existingAccount.id)),
          db
            .update(recentActivityLogs)
            .set({ userId })
            .where(eq(recentActivityLogs.igAccountId, existingAccount.id)),
          db
            .update(capturedLeads)
            .set({ userId })
            .where(eq(capturedLeads.igAccountId, existingAccount.id)),
          db
            .update(emailCaptureSessions)
            .set({ userId, updatedAt: now })
            .where(eq(emailCaptureSessions.igAccountId, existingAccount.id)),
          db
            .update(automationDeliveries)
            .set({ userId })
            .where(eq(automationDeliveries.igAccountId, existingAccount.id)),
        ]);
      } else {
        (
          db as unknown as {
            transaction: <T>(fn: (tx: typeof db) => T) => T;
          }
        ).transaction((tx) => {
          tx.update(automationRules)
            .set({ userId, updatedAt: now })
            .where(eq(automationRules.igAccountId, existingAccount.id))
            .run();
          tx.update(scheduledPosts)
            .set({ userId, updatedAt: now })
            .where(eq(scheduledPosts.igAccountId, existingAccount.id))
            .run();
          tx.update(linkInBioPages)
            .set({ userId, updatedAt: now })
            .where(eq(linkInBioPages.igAccountId, existingAccount.id))
            .run();
          tx.update(dailyAnalytics)
            .set({ userId })
            .where(eq(dailyAnalytics.igAccountId, existingAccount.id))
            .run();
          tx.update(recentActivityLogs)
            .set({ userId })
            .where(eq(recentActivityLogs.igAccountId, existingAccount.id))
            .run();
          tx.update(capturedLeads)
            .set({ userId })
            .where(eq(capturedLeads.igAccountId, existingAccount.id))
            .run();
          tx.update(emailCaptureSessions)
            .set({ userId, updatedAt: now })
            .where(eq(emailCaptureSessions.igAccountId, existingAccount.id))
            .run();
          tx.update(automationDeliveries)
            .set({ userId })
            .where(eq(automationDeliveries.igAccountId, existingAccount.id))
            .run();
        });
      }
    } else {
      await db
        .update(igAccounts)
        .set({
          userId,
          igAppScopedId: profile.igAppScopedId,
          username: profile.username,
          profilePicUrl: profile.profilePicUrl,
          accountType: profile.accountType,
          accessTokenEncrypted: encryptedToken,
          tokenMode,
          tokenExpiresAt: profile.expiresAt,
          lastRefreshedAt: now,
          isActive: 1,
        })
        .where(eq(igAccounts.id, existingAccount.id));
    }
  } else {
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    const plan = user?.plan ?? 'free';
    const maxAccounts = PLAN_POLICIES[plan].maxIgAccounts;

    igAccountId = crypto.randomUUID();
    // Atomic conditional insert: count only active accounts so concurrent
    // connect callbacks cannot exceed maxIgAccounts.
    await db.run(sql`
      INSERT INTO ig_accounts (
        id, user_id, ig_user_id, ig_app_scoped_id, username, profile_pic_url, account_type,
        access_token_encrypted, token_mode, token_expires_at, last_refreshed_at,
        is_active, created_at
      )
      SELECT
        ${igAccountId},
        ${userId},
        ${profile.igScopedUserId},
        ${profile.igAppScopedId},
        ${profile.username},
        ${profile.profilePicUrl},
        ${profile.accountType},
        ${encryptedToken},
        ${tokenMode},
        ${profile.expiresAt},
        ${now},
        1,
        ${now}
      WHERE (
        SELECT COUNT(*) FROM ig_accounts
        WHERE user_id = ${userId} AND is_active = 1
      ) < ${maxAccounts}
    `);

    const [inserted] = await db
      .select({ id: igAccounts.id })
      .from(igAccounts)
      .where(eq(igAccounts.id, igAccountId))
      .limit(1);
    if (!inserted) {
      throw new Error(
        `Your ${plan} plan allows up to ${maxAccounts} Instagram account(s). Upgrade to connect more.`,
      );
    }

    const baseSlug =
      profile.username.toLowerCase().replace(/[^a-z0-9._]/g, '') ||
      `creator_${igAccountId.slice(0, 6)}`;
    const [slugTaken] = await db
      .select({ id: linkInBioPages.id })
      .from(linkInBioPages)
      .where(eq(linkInBioPages.slug, baseSlug))
      .limit(1);
    const initialSlug = slugTaken
      ? `${baseSlug.slice(0, 34)}_${igAccountId.slice(0, 5)}`
      : baseSlug;

    await db
      .insert(linkInBioPages)
      .values({
        id: crypto.randomUUID(),
        userId,
        igAccountId,
        slug: initialSlug,
        displayName: `@${profile.username}`,
        bioText: 'Links and guides',
        avatarUrl: profile.profilePicUrl,
        themeJson: JSON.stringify({
          preset: 'ink',
          bgColor: '#0A0A0C',
          cardColor: '#17171B',
          accentColor: '#612DF5',
          textColor: '#F4F4F6',
        }),
        totalViews: 0,
        updatedAt: now,
      })
      .onConflictDoNothing();
  }

  // Subscribe IG account to comments, messages & postback webhooks. A failed
  // subscription means no events will ever arrive — surface it so the
  // user sees the error on the connect redirect and can retry, instead
  // of a dashboard that looks connected but never fires.
  const graphBaseUrl = resolveGraphBaseUrl(config, tokenMode);
  try {
    await subscribeAccountWebhooks(
      profile.igScopedUserId,
      profile.accessToken,
      config.metaGraphVersion,
      graphBaseUrl,
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`Webhook subscription failed: ${msg.slice(0, 300)}`);
  }

  await adapters.cacheDelete(`acct_ctx:${profile.igScopedUserId}`);
  if (profile.igAppScopedId && profile.igAppScopedId !== profile.igScopedUserId) {
    await adapters.cacheDelete(`acct_ctx:${profile.igAppScopedId}`);
  }
  return { userId, igAccountId, username: profile.username };
}

export async function runDailyMaintenanceCron(
  db: AppDb,
  config: AppConfig,
): Promise<{ refreshed: number; deactivated: number }> {
  const now = Date.now();
  let refreshed = 0;
  let deactivated = 0;

  try {
    // Only standalone Instagram tokens use ig_refresh_token; Unified SUATs do not.
    const refreshCutoff = now - TOKEN_REFRESH_THRESHOLD_MS;
    const staleAccounts = await db
      .select()
      .from(igAccounts)
      .where(
        and(
          eq(igAccounts.isActive, 1),
          eq(igAccounts.tokenMode, 'instagram'),
          lt(igAccounts.lastRefreshedAt, refreshCutoff),
        ),
      )
      .orderBy(asc(igAccounts.lastRefreshedAt))
      .limit(25);

    for (const acct of staleAccounts) {
      try {
        const currentToken = await decryptSecret(
          acct.accessTokenEncrypted,
          config.tokenEncryptionKey,
        );
        const url =
          `https://graph.instagram.com/refresh_access_token` +
          `?grant_type=ig_refresh_token` +
          `&access_token=${encodeURIComponent(currentToken)}`;
        const res = await fetchWithTimeout(url);
        if (!res.ok) {
          if (res.status === 400 || res.status === 401) {
            await db
              .update(igAccounts)
              .set({ isActive: 0 })
              .where(eq(igAccounts.id, acct.id));
            deactivated += 1;
            console.warn(
              `[cron] Deactivated @${acct.username} (${acct.id}) after token refresh HTTP ${res.status}`,
            );
          } else {
            console.warn(
              `[cron] Token refresh HTTP ${res.status} for @${acct.username} (${acct.id})`,
            );
          }
          continue;
        }
        const data = (await res.json()) as {
          access_token: string;
          expires_in?: number;
        };
        const encrypted = await encryptSecret(
          data.access_token,
          config.tokenEncryptionKey,
        );
        // P2-5: Refresh expiring Meta CDN profile_picture_url best-effort.
        let refreshedAvatarUrl: string | null = null;
        try {
          const meRes = await fetchWithTimeout(
            `https://graph.instagram.com/${config.metaGraphVersion}/me?fields=profile_picture_url`,
            { headers: { Authorization: `Bearer ${data.access_token}` } },
          );
          if (meRes.ok) {
            const meJson = (await meRes.json()) as {
              profile_picture_url?: string;
            };
            if (meJson.profile_picture_url) {
              refreshedAvatarUrl = meJson.profile_picture_url;
            }
          }
        } catch {
          // Non-fatal: keep existing avatarUrl if profile fetch fails.
        }
        await db
          .update(igAccounts)
          .set({
            accessTokenEncrypted: encrypted,
            tokenExpiresAt: now + (data.expires_in ?? 5184000) * 1000,
            lastRefreshedAt: now,
            ...(refreshedAvatarUrl ? { profilePicUrl: refreshedAvatarUrl } : {}),
          })
          .where(eq(igAccounts.id, acct.id));
        if (refreshedAvatarUrl) {
          await db
            .update(linkInBioPages)
            .set({ avatarUrl: refreshedAvatarUrl, updatedAt: now })
            .where(eq(linkInBioPages.igAccountId, acct.id));
        }
        refreshed += 1;
      } catch (err) {
        console.warn(
          `[cron] Token refresh failed for @${acct.username} (${acct.id}):`,
          err,
        );
      }
    }

    // Also refresh expiring Meta CDN profile pictures for Unified Login accounts
    // (never calls ig_refresh_token on SUAT tokens).
    const staleUnifiedAccounts = await db
      .select()
      .from(igAccounts)
      .where(
        and(
          eq(igAccounts.isActive, 1),
          eq(igAccounts.tokenMode, 'unified'),
          lt(igAccounts.lastRefreshedAt, refreshCutoff),
        ),
      )
      .orderBy(asc(igAccounts.lastRefreshedAt))
      .limit(25);

    for (const acct of staleUnifiedAccounts) {
      try {
        const currentToken = await decryptSecret(
          acct.accessTokenEncrypted,
          config.tokenEncryptionKey,
        );
        const meRes = await fetchWithTimeout(
          `https://graph.facebook.com/${config.metaGraphVersion}/${encodeURIComponent(acct.igUserId)}?fields=profile_picture_url`,
          { headers: { Authorization: `Bearer ${currentToken}` } },
        );
        if (meRes.ok) {
          const meJson = (await meRes.json()) as {
            profile_picture_url?: string;
          };
          if (meJson.profile_picture_url) {
            await db
              .update(igAccounts)
              .set({
                profilePicUrl: meJson.profile_picture_url,
                lastRefreshedAt: now,
              })
              .where(eq(igAccounts.id, acct.id));
            await db
              .update(linkInBioPages)
              .set({
                avatarUrl: meJson.profile_picture_url,
                updatedAt: now,
              })
              .where(eq(linkInBioPages.igAccountId, acct.id));
          } else {
            await db
              .update(igAccounts)
              .set({ lastRefreshedAt: now })
              .where(eq(igAccounts.id, acct.id));
          }
        }
      } catch (err) {
        console.warn(
          `[cron] Avatar refresh failed for unified @${acct.username} (${acct.id}):`,
          err,
        );
      }
    }
  } finally {
    const cleanups: Array<[string, () => Promise<unknown>]> = [
      [
        'processed_events',
        () =>
          db
            .delete(processedEvents)
            .where(lt(processedEvents.createdAt, now - EVENT_DEDUP_RETENTION_MS)),
      ],
      [
        'recent_activity_logs',
        () =>
          db
            .delete(recentActivityLogs)
            .where(lt(recentActivityLogs.createdAt, now - ACTIVITY_LOG_RETENTION_MS)),
      ],
      [
        'rate_counters',
        () =>
          db
            .delete(rateCounters)
            .where(lt(rateCounters.windowStart, now - 7 * 24 * 60 * 60 * 1000)),
      ],
      [
        'auth_attempts',
        () =>
          db
            .delete(authAttempts)
            .where(lt(authAttempts.createdAt, now - 30 * 24 * 60 * 60 * 1000)),
      ],
      [
        'webhook_events',
        () =>
          db
            .delete(webhookEvents)
            .where(lt(webhookEvents.createdAt, now - EVENT_DEDUP_RETENTION_MS)),
      ],
      [
        'job_queue',
        () =>
          db
            .delete(jobQueue)
            .where(
              and(
                ne(jobQueue.status, 'pending'),
                ne(jobQueue.status, 'processing'),
                lt(jobQueue.updatedAt, now - EVENT_DEDUP_RETENTION_MS),
              ),
            ),
      ],
      [
        'stale_sending_deliveries',
        () =>
          db
            .delete(automationDeliveries)
            .where(
              and(
                eq(automationDeliveries.reminderStatus, 'sending'),
                lt(automationDeliveries.createdAt, now - EVENT_DEDUP_RETENTION_MS),
              ),
            ),
      ],
      [
        'expired_email_capture_sessions',
        () =>
          db
            .delete(emailCaptureSessions)
            .where(
              sql`${emailCaptureSessions.id} IN (SELECT id FROM email_capture_sessions WHERE expires_at < ${now - EVENT_DEDUP_RETENTION_MS} LIMIT 500)`,
            ),
      ],
      [
        'old_terminal_deliveries',
        () =>
          db
            .delete(automationDeliveries)
            .where(
              sql`${automationDeliveries.id} IN (SELECT id FROM automation_deliveries WHERE reminder_status NOT IN ('pending', 'sending') AND created_at < ${now - 90 * 24 * 60 * 60 * 1000} LIMIT 500)`,
            ),
      ],
      [
        'expired_pending_uploads',
        async () => {
          const expired = await db
            .select({ r2Key: pendingUploads.r2Key })
            .from(pendingUploads)
            .where(
              and(
                sql`${pendingUploads.attachedAt} IS NULL`,
                lt(pendingUploads.expiresAt, now),
              ),
            )
            .limit(100);
          if (expired.length > 0) {
            const keys = expired.map((r) => r.r2Key);
            let deleted = false;
            try {
              await deleteR2Objects(config, keys);
              deleted = true;
            } catch (r2Err) {
              console.error(
                '[maintenance] Failed to delete expired pending_uploads from R2; retaining DB rows for retry:',
                r2Err,
              );
            }
            if (deleted) {
              for (const key of keys) {
                await db
                  .delete(pendingUploads)
                  .where(eq(pendingUploads.r2Key, key));
              }
            }
          }
          // Prune old records of already-attached uploads after 7 days
          await db
            .delete(pendingUploads)
            .where(
              and(
                sql`${pendingUploads.attachedAt} IS NOT NULL`,
                lt(pendingUploads.attachedAt, now - 7 * 24 * 60 * 60 * 1000),
              ),
            );
        },
      ],
      [
        'expired_failed_post_media',
        async () => {
          const aged = await db
            .select({ id: scheduledPosts.id, r2KeysJson: scheduledPosts.r2KeysJson })
            .from(scheduledPosts)
            .where(
              and(
                eq(scheduledPosts.status, 'failed'),
                lt(scheduledPosts.updatedAt, now - 30 * 24 * 60 * 60 * 1000),
                ne(scheduledPosts.r2KeysJson, '[]'),
              ),
            )
            .limit(50);
          for (const row of aged) {
            const keys = parseR2Keys(row.r2KeysJson);
            if (keys.length > 0) {
              await deleteR2Objects(config, keys).catch(() => {});
            }
            await db
              .update(scheduledPosts)
              .set({ r2KeysJson: '[]', updatedAt: now })
              .where(
                and(
                  eq(scheduledPosts.id, row.id),
                  eq(scheduledPosts.status, 'failed'),
                ),
              );
          }
        },
      ],
    ];
    for (const [label, runCleanup] of cleanups) {
      try {
        await runCleanup();
      } catch (err) {
        console.warn(`[cron] Cleanup failed for ${label}:`, err);
      }
    }
  }

  return { refreshed, deactivated };
}
