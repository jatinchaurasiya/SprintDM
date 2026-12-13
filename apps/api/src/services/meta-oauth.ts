import { eq, lt, and } from 'drizzle-orm';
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
  linkInBioPages,
  processedEvents,
  recentActivityLogs,
  rateCounters,
  authAttempts,
} from '../db/schema.js';
import { decryptSecret, encryptSecret } from '../lib/crypto.js';
import { resolveGraphBaseUrl } from './meta-graph.js';

export function buildInstagramAuthUrl(config: AppConfig, state: string): string {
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
    force_reauth: 'true',
    client_id: config.instagramAppId,
    redirect_uri: config.metaOauthRedirectUri,
    response_type: 'code',
    scope: META_OAUTH_SCOPES.join(','),
    state,
  });
  return `https://www.instagram.com/oauth/authorize?${params.toString()}`;
}

interface ResolvedInstagramProfile {
  igScopedUserId: string;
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

  const tokenRes = await fetch(
    `https://graph.facebook.com/${config.metaGraphVersion}/oauth/access_token?${tokenParams.toString()}`,
  );
  if (!tokenRes.ok) {
    const errText = await tokenRes.text();
    throw new Error(`Unified Login token exchange failed: ${errText}`);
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
  let assignedRes = await fetch(
    `https://graph.facebook.com/${config.metaGraphVersion}/me/assigned_instagram_accounts` +
      `?fields=id,username,profile_picture_url&access_token=${encodeURIComponent(accessToken)}`,
  );
  if (!assignedRes.ok) {
    assignedRes = await fetch(
      `https://graph.facebook.com/${config.metaGraphVersion}/me/assigned_instagram_accounts` +
        `?fields=id,username&access_token=${encodeURIComponent(accessToken)}`,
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
    const debugRes = await fetch(
      `https://graph.facebook.com/${config.metaGraphVersion}/debug_token` +
        `?input_token=${encodeURIComponent(accessToken)}` +
        `&access_token=${encodeURIComponent(appAccessToken)}`,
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
    let profileRes = await fetch(
      `https://graph.facebook.com/${config.metaGraphVersion}/${encodeURIComponent(targetId)}` +
        `?fields=id,username,profile_picture_url&access_token=${encodeURIComponent(accessToken)}`,
    );
    if (!profileRes.ok) {
      profileRes = await fetch(
        `https://graph.facebook.com/${config.metaGraphVersion}/${encodeURIComponent(targetId)}` +
          `?fields=id,username&access_token=${encodeURIComponent(accessToken)}`,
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

  const shortRes = await fetch('https://api.instagram.com/oauth/access_token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  });
  if (!shortRes.ok) {
    const errText = await shortRes.text();
    throw new Error(`Instagram short-lived token exchange failed: ${errText}`);
  }
  const shortRaw = (await shortRes.json()) as {
    access_token?: string;
    data?: Array<{ access_token?: string }>;
  };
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
  const longRes = await fetch(longUrl);
  if (!longRes.ok) {
    const errText = await longRes.text();
    throw new Error(`Instagram long-lived token exchange failed: ${errText}`);
  }
  const longData = (await longRes.json()) as {
    access_token: string;
    expires_in?: number;
  };

  // 3. Fetch profile
  const meUrl =
    `https://graph.instagram.com/${config.metaGraphVersion}/me` +
    `?fields=user_id,username,account_type,profile_picture_url` +
    `&access_token=${encodeURIComponent(longData.access_token)}`;
  const meRes = await fetch(meUrl);
  if (!meRes.ok) {
    const errText = await meRes.text();
    throw new Error(`Instagram /me fetch failed: ${errText}`);
  }
  const meRaw = (await meRes.json()) as {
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
  };
  const me = meRaw.data?.[0] ?? meRaw;
  const igScopedUserId = String(me.user_id ?? me.id ?? '');
  if (!igScopedUserId || !me.username) {
    throw new Error('Instagram /me response missing user_id or username');
  }

  return {
    igScopedUserId,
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
    await db
      .update(igAccounts)
      .set({
        userId,
        username: profile.username,
        profilePicUrl: profile.profilePicUrl,
        accountType: profile.accountType,
        accessTokenEncrypted: encryptedToken,
        tokenExpiresAt: profile.expiresAt,
        lastRefreshedAt: now,
        isActive: 1,
      })
      .where(eq(igAccounts.id, existingAccount.id));
  } else {
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    const plan = user?.plan ?? 'free';
    const currentAccounts = await db
      .select()
      .from(igAccounts)
      .where(eq(igAccounts.userId, userId));
    if (currentAccounts.length >= PLAN_POLICIES[plan].maxIgAccounts) {
      throw new Error(
        `Your ${plan} plan allows up to ${PLAN_POLICIES[plan].maxIgAccounts} Instagram account(s). Upgrade to connect more.`,
      );
    }

    igAccountId = crypto.randomUUID();
    await db.insert(igAccounts).values({
      id: igAccountId,
      userId,
      igUserId: profile.igScopedUserId,
      username: profile.username,
      profilePicUrl: profile.profilePicUrl,
      accountType: profile.accountType,
      accessTokenEncrypted: encryptedToken,
      tokenExpiresAt: profile.expiresAt,
      lastRefreshedAt: now,
      isActive: 1,
      createdAt: now,
    });

    const baseSlug = profile.username.toLowerCase().replace(/[^a-z0-9._]/g, '');
    await db
      .insert(linkInBioPages)
      .values({
        id: crypto.randomUUID(),
        userId,
        igAccountId,
        slug: baseSlug || `creator_${igAccountId.slice(0, 6)}`,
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

  // Subscribe IG account to comments & messages webhooks. A failed
  // subscription means no events will ever arrive — surface it so the
  // user sees the error on the connect redirect and can retry, instead
  // of a dashboard that looks connected but never fires.
  const graphBaseUrl = resolveGraphBaseUrl(config);
  const subRes = await fetch(
    `${graphBaseUrl}/${config.metaGraphVersion}/${encodeURIComponent(
      profile.igScopedUserId,
    )}/subscribed_apps?subscribed_fields=comments,messages&access_token=${encodeURIComponent(
      profile.accessToken,
    )}`,
    { method: 'POST' },
  );
  if (!subRes.ok) {
    const body = await subRes.text().catch(() => '');
    throw new Error(
      `Webhook subscription failed (${subRes.status}): ${body.slice(0, 300)}`,
    );
  }

  await adapters.cacheDelete(`acct_ctx:${profile.igScopedUserId}`);
  return { userId, igAccountId, username: profile.username };
}

export async function runDailyMaintenanceCron(
  db: AppDb,
  config: AppConfig,
): Promise<{ refreshed: number; deactivated: number }> {
  const now = Date.now();
  let refreshed = 0;
  let deactivated = 0;

  // Unified Login uses System User Access Tokens (no ig_refresh_token needed)
  if (!config.metaLoginConfigId) {
    const refreshCutoff = now - TOKEN_REFRESH_THRESHOLD_MS;
    const staleAccounts = await db
      .select()
      .from(igAccounts)
      .where(
        and(
          eq(igAccounts.isActive, 1),
          lt(igAccounts.lastRefreshedAt, refreshCutoff),
        ),
      );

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
        const res = await fetch(url);
        if (!res.ok) {
          if (res.status === 400 || res.status === 401) {
            await db
              .update(igAccounts)
              .set({ isActive: 0 })
              .where(eq(igAccounts.id, acct.id));
            deactivated += 1;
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
        await db
          .update(igAccounts)
          .set({
            accessTokenEncrypted: encrypted,
            tokenExpiresAt: now + (data.expires_in ?? 5184000) * 1000,
            lastRefreshedAt: now,
          })
          .where(eq(igAccounts.id, acct.id));
        refreshed += 1;
      } catch {
        // Skip on transient network error
      }
    }
  }

  await db
    .delete(processedEvents)
    .where(lt(processedEvents.createdAt, now - EVENT_DEDUP_RETENTION_MS));
  await db
    .delete(recentActivityLogs)
    .where(lt(recentActivityLogs.createdAt, now - ACTIVITY_LOG_RETENTION_MS));
  await db
    .delete(rateCounters)
    .where(lt(rateCounters.windowStart, now - 7 * 24 * 60 * 60 * 1000));
  await db
    .delete(authAttempts)
    .where(lt(authAttempts.createdAt, now - 30 * 24 * 60 * 60 * 1000));

  return { refreshed, deactivated };
}
