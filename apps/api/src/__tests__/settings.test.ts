import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { eq } from 'drizzle-orm';
import { describe, it, expect, beforeEach } from 'vitest';
import { createSqliteDb, schema } from '../db/index.js';
import type { AppConfig, RuntimeAdapters } from '../adapters/types.js';
import { createApp } from '../app.js';
import { encryptSecret } from '../lib/crypto.js';
import { signJwt } from '../lib/jwt.js';

const TEST_KEY = 'MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=';

function createTestConfig(): AppConfig {
  return {
    runtimeTarget: 'vps',
    siteUrl: 'https://sprintdm.site',
    appUrl: 'http://localhost:5173',
    apiUrl: 'http://localhost:8787',
    jwtSecret: 'test-jwt-secret',
    tokenEncryptionKey: TEST_KEY,
    instagramAppId: 'ig_app_1',
    instagramAppSecret: 'ig_secret_1',
    metaAppId: 'app_1',
    metaAppSecret: 'secret_1',
    metaLoginConfigId: '',
    metaWebhookVerifyToken: 'verify_1',
    metaOauthRedirectUri: 'http://localhost:8787/api/ig/callback',
    metaGraphVersion: 'v21.0',
    r2AccountId: '',
    r2AccessKeyId: '',
    r2SecretAccessKey: '',
    r2BucketName: 'sprintdm-media',
    r2PublicBaseUrl: 'https://media.sprintdm.site',
    dodoApiKey: '',
    dodoWebhookSecret: '',
    dodoProductIdLifetime: '',
    dodoCheckoutUrl: '',
    googleClientId: '',
    googleClientSecret: '',
    googleRedirectUri: 'http://localhost:8787/api/auth/google/callback',
  };
}

function createTestAdapters(): RuntimeAdapters {
  const cache = new Map<string, unknown>();
  const counters = new Map<string, number>();
  return {
    async enqueue() {},
    async cacheGet<T>(key: string) {
      return (cache.get(key) as T) ?? null;
    },
    async cacheSet<T>(key: string, val: T) {
      cache.set(key, val);
    },
    async cacheDelete(key: string) {
      cache.delete(key);
    },
    async incrementCounter(key: string) {
      const next = (counters.get(key) ?? 0) + 1;
      counters.set(key, next);
      return next;
    },
  };
}

function setupInMemoryDb() {
  const sqlite = new Database(':memory:');
  const migrationsDir = join(process.cwd(), 'src/db/migrations');
  const files = readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  for (const file of files) {
    const migrationSql = readFileSync(join(migrationsDir, file), 'utf8');
    for (const stmt of migrationSql.split('--> statement-breakpoint')) {
      const trimmed = stmt.trim();
      if (trimmed) sqlite.exec(trimmed);
    }
  }
  return createSqliteDb(sqlite);
}

describe('settings & account lifecycle endpoints', () => {
  let db: ReturnType<typeof setupInMemoryDb>;
  let config: AppConfig;
  let adapters: RuntimeAdapters;

  beforeEach(() => {
    db = setupInMemoryDb();
    config = createTestConfig();
    adapters = createTestAdapters();
  });

  function makeApp() {
    return createApp(() => ({
      getDb: () => db,
      getConfig: () => config,
      getAdapters: () => adapters,
    }));
  }

  it('supports profile update, email linking, password setup/change, and token rotation', async () => {
    const now = Date.now();
    await db.insert(schema.users).values([
      {
        id: 'u_ig',
        email: null,
        name: 'ig_creator',
        authProvider: 'instagram',
        plan: 'lifetime',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'u_other',
        email: 'taken@sprintdm.site',
        name: 'Other',
        authProvider: 'email',
        plan: 'free',
        createdAt: now,
        updatedAt: now,
      },
    ]);

    const app = makeApp();
    const initialToken = await signJwt('u_ig', config.jwtSecret, 3600, 0);
    const cookie = `sprintdm_session=${initialToken}`;

    // /me exposes metadata without secrets
    const meRes = await app.request('/api/auth/me', { headers: { Cookie: cookie } });
    expect(meRes.status).toBe(200);
    const meJson = (await meRes.json()) as {
      user: { authProvider: string; hasPassword: boolean; createdAt: number };
    };
    expect(meJson.user.authProvider).toBe('instagram');
    expect(meJson.user.hasPassword).toBe(false);
    expect(meJson.user.createdAt).toBe(now);
    expect(meJson.user).not.toHaveProperty('passwordHash');

    // Setting password before linking email fails 400
    const noEmailPw = await app.request('/api/auth/password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ newPassword: 'StrongPassword1!' }),
    });
    expect(noEmailPw.status).toBe(400);

    // Linking an already-used email fails 409
    const dupEmail = await app.request('/api/auth/profile', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ name: 'Jatin', email: 'taken@sprintdm.site' }),
    });
    expect(dupEmail.status).toBe(409);

    // Linking fresh email + updating name succeeds
    const updateRes = await app.request('/api/auth/profile', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ name: 'Jatin Creator', email: 'jatin@sprintdm.site' }),
    });
    expect(updateRes.status).toBe(200);

    // Trying to overwrite already-linked email fails 400
    const changeEmailRes = await app.request('/api/auth/profile', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ name: 'Jatin Creator', email: 'new@sprintdm.site' }),
    });
    expect(changeEmailRes.status).toBe(400);

    // Setting password for the first time succeeds and rotates tokenVersion
    const setPwRes = await app.request('/api/auth/password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ newPassword: 'FirstPassword!99' }),
    });
    expect(setPwRes.status).toBe(200);
    const setCookieHeader = setPwRes.headers.get('set-cookie') ?? '';
    const newSessionPair = setCookieHeader
      .split(',')
      .find((s) => s.includes('sprintdm_session=') && !s.includes('Max-Age=0'));
    expect(newSessionPair).toBeTruthy();

    // Old JWT (tv=0) is now revoked
    const staleMe = await app.request('/api/auth/me', { headers: { Cookie: cookie } });
    expect(staleMe.status).toBe(401);

    // New session works with tv=1
    const newToken = await signJwt('u_ig', config.jwtSecret, 3600, 1);
    const newCookie = `sprintdm_session=${newToken}`;

    // Changing password with wrong current password returns 401
    const wrongPw = await app.request('/api/auth/password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: newCookie },
      body: JSON.stringify({
        currentPassword: 'WrongPassword!',
        newPassword: 'SecondPassword!99',
      }),
    });
    expect(wrongPw.status).toBe(401);

    // Changing password with right current password succeeds
    const changePw = await app.request('/api/auth/password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: newCookie },
      body: JSON.stringify({
        currentPassword: 'FirstPassword!99',
        newPassword: 'SecondPassword!99',
      }),
    });
    expect(changePw.status).toBe(200);

    // logout-all revokes the active session (tv=2 -> tv=3)
    const tv2Cookie = `sprintdm_session=${await signJwt('u_ig', config.jwtSecret, 3600, 2)}`;
    const logoutAll = await app.request('/api/auth/logout-all', {
      method: 'POST',
      headers: { Cookie: tv2Cookie },
    });
    expect(logoutAll.status).toBe(200);
    const afterLogoutAll = await app.request('/api/auth/me', {
      headers: { Cookie: tv2Cookie },
    });
    expect(afterLogoutAll.status).toBe(401);
  });

  it('exports workspace JSON without secrets and permanently deletes account with confirm=DELETE', async () => {
    const now = Date.now();
    await db.insert(schema.users).values({
      id: 'u_del',
      email: 'del@sprintdm.site',
      name: 'Delete Me',
      passwordHash: 'pbkdf2_sha256$100000$abcd$ef01',
      authProvider: 'email',
      plan: 'free',
      createdAt: now,
      updatedAt: now,
    });
    const enc = await encryptSecret('secret_ig_token', TEST_KEY);
    await db.insert(schema.igAccounts).values({
      id: 'acct_del',
      userId: 'u_del',
      igUserId: 'ig_del_1',
      username: 'delete_me_ig',
      accountType: 'CREATOR',
      tokenMode: 'instagram',
      accessTokenEncrypted: enc,
      tokenExpiresAt: now + 86400_000,
      lastRefreshedAt: now,
      isActive: 1,
      createdAt: now,
    });
    await db.insert(schema.automationRules).values({
      id: 'rule_del',
      userId: 'u_del',
      igAccountId: 'acct_del',
      name: 'Rule to remove',
      triggerType: 'dm_keyword',
      targetScope: 'specific_media',
      matchType: 'contains',
      keywordsJson: '["hello"]',
      dmText: 'Hi!',
      isEnabled: 1,
      createdAt: now,
      updatedAt: now,
    });
    await db.insert(schema.monthlyUsage).values({
      userId: 'u_del',
      monthKey: '2026-12',
      dmsSent: 3,
      postsScheduled: 1,
    });

    const app = makeApp();
    const cookie = `sprintdm_session=${await signJwt('u_del', config.jwtSecret, 3600, 0)}`;

    // Export succeeds and strips secrets
    const exportRes = await app.request('/api/auth/export', {
      headers: { Cookie: cookie },
    });
    expect(exportRes.status).toBe(200);
    expect(exportRes.headers.get('content-disposition')).toContain(
      'sprintdm-data-export.json',
    );
    const exportText = await exportRes.text();
    expect(exportText).not.toContain('passwordHash');
    expect(exportText).not.toContain('accessTokenEncrypted');
    expect(exportText).not.toContain('secret_ig_token');
    expect(exportText).toContain('delete_me_ig');
    expect(exportText).toContain('Rule to remove');

    // Delete without DELETE confirmation fails 400
    const badDel = await app.request('/api/auth/account', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ confirm: 'no' }),
    });
    expect(badDel.status).toBe(400);

    // Delete with confirm='DELETE' removes user and all child records
    const delRes = await app.request('/api/auth/account', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ confirm: 'DELETE' }),
    });
    expect(delRes.status).toBe(200);

    const remainingUsers = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, 'u_del'));
    const remainingAccts = await db
      .select()
      .from(schema.igAccounts)
      .where(eq(schema.igAccounts.userId, 'u_del'));
    const remainingRules = await db
      .select()
      .from(schema.automationRules)
      .where(eq(schema.automationRules.userId, 'u_del'));
    const remainingUsage = await db
      .select()
      .from(schema.monthlyUsage)
      .where(eq(schema.monthlyUsage.userId, 'u_del'));
    expect(remainingUsers).toHaveLength(0);
    expect(remainingAccts).toHaveLength(0);
    expect(remainingRules).toHaveLength(0);
    expect(remainingUsage).toHaveLength(0);
  });
});
