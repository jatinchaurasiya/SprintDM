import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { Webhook } from 'standardwebhooks';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createSqliteDb, schema } from '../db/index.js';
import type { AppConfig, RuntimeAdapters } from '../adapters/types.js';
import { createApp } from '../app.js';
import { handleDodoWebhook } from '../services/dodo.js';
import { eq } from 'drizzle-orm';

const DODO_SECRET = 'whsec_dGVzdF9zZWNyZXRfa2V5XzEyMzQ1Njc4OTA=';

function setupDb() {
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

function testConfig(): AppConfig {
  return {
    runtimeTarget: 'vps',
    appUrl: 'http://localhost:5173',
    apiUrl: 'https://api.sprintdm.site',
    publicBioBaseUrl: 'https://sprintdm.site/@',
    jwtSecret: 'jwt_secret',
    tokenEncryptionKey: 'MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=',
    instagramAppId: 'ig_app_1',
    instagramAppSecret: 'ig_secret_1',
    metaAppId: 'm1',
    metaAppSecret: 'ms1',
    metaLoginConfigId: '',
    metaWebhookVerifyToken: 'vt1',
    metaOauthRedirectUri: 'https://api.sprintdm.site/api/ig/callback',
    metaGraphVersion: 'v21.0',
    r2AccountId: '',
    r2AccessKeyId: '',
    r2SecretAccessKey: '',
    r2BucketName: 'sprintdm-media',
    r2PublicBaseUrl: 'https://media.sprintdm.site',
    dodoApiKey: '',
    dodoWebhookSecret: DODO_SECRET,
    dodoProductIdLifetime: '',
    dodoCheckoutUrl: '',
    googleClientId: 'google_cid',
    googleClientSecret: 'google_csec',
    googleRedirectUri: 'https://api.sprintdm.site/api/auth/google/callback',
  };
}

function testAdapters(): RuntimeAdapters {
  return {
    async enqueue() {},
    async cacheGet() {
      return null;
    },
    async cacheSet() {},
    async cacheDelete() {},
    async incrementCounter() {
      return 1;
    },
  };
}

describe('Dodo billing webhook & Link-in-Bio public routes', () => {
  let db: ReturnType<typeof setupDb>;
  let config: AppConfig;
  let adapters: RuntimeAdapters;

  beforeEach(async () => {
    db = setupDb();
    config = testConfig();
    adapters = testAdapters();
    const now = Date.now();
    await db.insert(schema.users).values({
      id: 'u_1',
      email: 'u1@sprintdm.site',
      name: 'User One',
      plan: 'free',
      createdAt: now,
      updatedAt: now,
    });
  });

  it('upgrades user on payment.succeeded and downgrades on refund.succeeded', async () => {
    const wh = new Webhook(DODO_SECRET);
    const msgId1 = 'msg_pay_1';
    const ts = new Date();
    const body1 = JSON.stringify({
      type: 'payment.succeeded',
      data: {
        payment_id: 'pay_123',
        total_amount: 2900,
        currency: 'USD',
        customer: { customer_id: 'cus_123' },
        metadata: { user_id: 'u_1' },
      },
    });
    const sig1 = wh.sign(msgId1, ts, body1);

    const res1 = await handleDodoWebhook(db, config, adapters, body1, {
      'webhook-id': msgId1,
      'webhook-timestamp': String(Math.floor(ts.getTime() / 1000)),
      'webhook-signature': sig1,
    });
    expect(res1.status).toBe(200);

    let [user] = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, 'u_1'));
    expect(user?.plan).toBe('lifetime');

    // Now simulate refund
    const msgId2 = 'msg_refund_1';
    const body2 = JSON.stringify({
      type: 'refund.succeeded',
      data: {
        payment_id: 'pay_123',
        metadata: { user_id: 'u_1' },
      },
    });
    const sig2 = wh.sign(msgId2, ts, body2);

    const res2 = await handleDodoWebhook(db, config, adapters, body2, {
      'webhook-id': msgId2,
      'webhook-timestamp': String(Math.floor(ts.getTime() / 1000)),
      'webhook-signature': sig2,
    });
    expect(res2.status).toBe(200);

    [user] = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, 'u_1'));
    expect(user?.plan).toBe('free');
  });

  it('renders Link-in-Bio safely and tracks link clicks with 302 redirect', async () => {
    const now = Date.now();
    await db.insert(schema.igAccounts).values({
      id: 'acct_bio',
      userId: 'u_1',
      igUserId: 'ig_bio',
      username: 'rahul.creates',
      accountType: 'CREATOR',
      accessTokenEncrypted: 'enc',
      tokenExpiresAt: now + 10000,
      lastRefreshedAt: now,
      isActive: 1,
      createdAt: now,
    });
    await db.insert(schema.linkInBioPages).values({
      id: 'page_1',
      userId: 'u_1',
      igAccountId: 'acct_bio',
      slug: 'rahul.creates',
      displayName: 'Rahul <script>alert(1)</script>',
      bioText: 'My creator links',
      themeJson: '{}',
      totalViews: 0,
      updatedAt: now,
    });
    await db.insert(schema.linkInBioLinks).values({
      id: 'link_1',
      pageId: 'page_1',
      title: 'My Reel Guide',
      url: 'https://sprintdm.site/guide',
      sortOrder: 0,
      clicks: 0,
      isActive: 1,
    });

    const app = createApp(() => ({
      getDb: () => db,
      getConfig: () => config,
      getAdapters: () => adapters,
    }));

    const pageRes = await app.request('/u/@rahul.creates');
    expect(pageRes.status).toBe(200);
    const html = await pageRes.text();
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('Powered by SprintDM');

    const clickRes = await app.request('/u/rahul.creates/click/link_1');
    expect(clickRes.status).toBe(302);
    expect(clickRes.headers.get('location')).toBe('https://sprintdm.site/guide');

    const [linkRow] = await db
      .select()
      .from(schema.linkInBioLinks)
      .where(eq(schema.linkInBioLinks.id, 'link_1'));
    expect(linkRow?.clicks).toBe(1);
  });

  it('registers, logs in via email+password, and rejects wrong passwords', async () => {
    const app = createApp(() => ({
      getDb: () => db,
      getConfig: () => config,
      getAdapters: () => adapters,
    }));

    const regRes = await app.request('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Aarav',
        email: 'aarav@sprintdm.site',
        password: 'MyStrongPassword123',
      }),
    });
    expect(regRes.status).toBe(201);
    expect(regRes.headers.get('set-cookie')).toContain('sprintdm_session=');
    expect(regRes.headers.get('set-cookie')).toContain('sprintdm_logged_in=1');

    const badRes = await app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'aarav@sprintdm.site',
        password: 'wrong-password',
      }),
    });
    expect(badRes.status).toBe(401);

    const okRes = await app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'aarav@sprintdm.site',
        password: 'MyStrongPassword123',
      }),
    });
    expect(okRes.status).toBe(200);
  });

  it('redirects to Google OAuth and completes Google callback', async () => {
    const app = createApp(() => ({
      getDb: () => db,
      getConfig: () => config,
      getAdapters: () => adapters,
    }));

    const startRes = await app.request('/api/auth/google');
    expect(startRes.status).toBe(302);
    const location = startRes.headers.get('location')!;
    const authUrl = new URL(location);
    expect(authUrl.origin).toBe('https://accounts.google.com');
    const state = authUrl.searchParams.get('state')!;
    const cookieHeader = startRes.headers.get('set-cookie')!.split(';')[0]!;

    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: 'g_tok_123' }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            sub: 'google_sub_999',
            email: 'priya@gmail.com',
            name: 'Priya',
          }),
          { status: 200 },
        ),
      );

    const cbRes = await app.request(
      `/api/auth/google/callback?code=g_code_1&state=${encodeURIComponent(state)}`,
      { headers: { Cookie: cookieHeader } },
    );
    expect(cbRes.status).toBe(302);
    expect(cbRes.headers.get('location')).toBe('http://localhost:5173/dashboard');
    expect(cbRes.headers.get('set-cookie')).toContain('sprintdm_session=');
  });
});
