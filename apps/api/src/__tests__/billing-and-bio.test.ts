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
    siteUrl: 'https://sprintdm.site',
    appUrl: 'http://localhost:5173',
    apiUrl: 'https://api.sprintdm.site',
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

    const pageRes = await app.request('/@rahul.creates');
    expect(pageRes.status).toBe(200);
    const html = await pageRes.text();
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('Powered by SprintDM');
    expect(html).toContain('<link rel="canonical" href="https://sprintdm.site/@rahul.creates" />');
    expect(html).toContain('<meta name="robots" content="index, follow" />');
    expect(html).toContain('href="https://sprintdm.site"');
    expect(html).toContain('https://sprintdm.site/@rahul.creates/click/link_1');

    // Legacy /u/:slug permanently redirects to canonical sprintdm.site/@:slug
    const legacyRedirect = await app.request('/u/@rahul.creates');
    expect(legacyRedirect.status).toBe(301);
    expect(legacyRedirect.headers.get('location')).toBe('https://sprintdm.site/@rahul.creates');

    const clickRes = await app.request('/@rahul.creates/click/link_1');
    expect(clickRes.status).toBe(302);
    expect(clickRes.headers.get('location')).toBe('https://sprintdm.site/guide');

    // Legacy /u/:slug/click/:linkId continues working for older links in DMs
    const legacyClickRes = await app.request('/u/rahul.creates/click/link_1');
    expect(legacyClickRes.status).toBe(302);
    expect(legacyClickRes.headers.get('location')).toBe('https://sprintdm.site/guide');

    const [linkRow] = await db
      .select()
      .from(schema.linkInBioLinks)
      .where(eq(schema.linkInBioLinks.id, 'link_1'));
    expect(linkRow?.clicks).toBe(2);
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

  it('supports bio username availability checks, normalized socials, and sprintdm.site footer across all themes', async () => {
    const app = createApp(() => ({
      getDb: () => db,
      getConfig: () => config,
      getAdapters: () => adapters,
    }));

    const regRes = await app.request('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Creator Pro',
        email: 'creator@sprintdm.site',
        password: 'StrongPassword123',
      }),
    });
    expect(regRes.status).toBe(201);
    const cookie = regRes.headers.get('set-cookie')!.split(';')[0]!;

    const [createdUser] = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.email, 'creator@sprintdm.site'));
    expect(createdUser).toBeDefined();
    await db
      .update(schema.users)
      .set({ plan: 'lifetime' })
      .where(eq(schema.users.id, createdUser!.id));

    const now = Date.now();
    await db.insert(schema.igAccounts).values([
      {
        id: 'acct_taken',
        userId: 'u_1',
        igUserId: 'ig_taken',
        username: 'taken_user',
        accountType: 'CREATOR',
        accessTokenEncrypted: 'enc',
        tokenExpiresAt: now + 10000,
        lastRefreshedAt: now,
        isActive: 1,
        createdAt: now,
      },
      {
        id: 'acct_pro',
        userId: createdUser!.id,
        igUserId: 'ig_pro',
        username: 'maya.studio',
        accountType: 'CREATOR',
        accessTokenEncrypted: 'enc',
        tokenExpiresAt: now + 10000,
        lastRefreshedAt: now,
        isActive: 1,
        createdAt: now,
      },
    ]);
    await db.insert(schema.linkInBioPages).values({
      id: 'page_taken',
      userId: 'u_1',
      igAccountId: 'acct_taken',
      slug: 'maya',
      displayName: 'Taken User',
      bioText: '',
      themeJson: '{}',
      totalViews: 0,
      updatedAt: now,
    });

    const reservedRes = await app.request(
      '/api/bio/check-slug?slug=admin&igAccountId=acct_pro',
      { headers: { Cookie: cookie } },
    );
    expect(reservedRes.status).toBe(200);
    const reservedBody = (await reservedRes.json()) as {
      available: boolean;
      reason: string;
    };
    expect(reservedBody.available).toBe(false);
    expect(reservedBody.reason).toBe('reserved');

    const takenRes = await app.request(
      '/api/bio/check-slug?slug=@maya&igAccountId=acct_pro',
      { headers: { Cookie: cookie } },
    );
    expect(takenRes.status).toBe(200);
    const takenBody = (await takenRes.json()) as {
      available: boolean;
      reason: string;
      suggestions: string[];
    };
    expect(takenBody.available).toBe(false);
    expect(takenBody.reason).toBe('taken');
    expect(takenBody.suggestions.length).toBeGreaterThan(0);

    const freeRes = await app.request(
      '/api/bio/check-slug?slug=maya.studio&igAccountId=acct_pro',
      { headers: { Cookie: cookie } },
    );
    expect(freeRes.status).toBe(200);
    expect(((await freeRes.json()) as { available: boolean }).available).toBe(true);

    // Reject javascript: XSS in socials
    const badSocialRes = await app.request('/api/bio', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        igAccountId: 'acct_pro',
        slug: 'maya.studio',
        displayName: 'Maya Studio',
        bioText: 'Design systems & templates',
        theme: { preset: 'mono' },
        links: [{ title: 'Shop', url: 'https://maya.studio/shop', isActive: true }],
        socials: [{ platform: 'website', url: 'javascript:alert(1)', isActive: true }],
      }),
    });
    expect(badSocialRes.status).toBe(400);

    // Save valid theme ('mono'), handle-normalized socials, and links
    const saveRes = await app.request('/api/bio', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        igAccountId: 'acct_pro',
        slug: 'maya.studio',
        displayName: 'Maya Studio',
        bioText: 'Design systems & templates',
        theme: {
          preset: 'mono',
          bgColor: '#FFFFFF',
          cardColor: '#111111',
          accentColor: '#111111',
          textColor: '#111111',
        },
        links: [{ title: 'UI Kit', url: 'https://maya.studio/kit', isActive: true }],
        socials: [
          { platform: 'instagram', url: '@maya.studio', isActive: true },
          { platform: 'email', url: 'hi@maya.studio', isActive: true },
        ],
      }),
    });
    expect(saveRes.status).toBe(200);

    const getRes = await app.request('/api/bio?igAccountId=acct_pro', {
      headers: { Cookie: cookie },
    });
    expect(getRes.status).toBe(200);
    const bioPayload = (await getRes.json()) as {
      page: {
        slug: string;
        socials: Array<{ platform: string; url: string; isActive: boolean }>;
      };
      links: Array<{ title: string }>;
    };
    expect(bioPayload.page.slug).toBe('maya.studio');
    expect(bioPayload.page.socials).toHaveLength(2);
    expect(bioPayload.page.socials[0]?.url).toBe('https://instagram.com/maya.studio');
    expect(bioPayload.page.socials[1]?.url).toBe('mailto:hi@maya.studio');

    // Public HTML renders socials and sprintdm.site footer even on lifetime plan & mono theme
    const publicHtmlRes = await app.request('/@maya.studio');
    expect(publicHtmlRes.status).toBe(200);
    const publicHtml = await publicHtmlRes.text();
    expect(publicHtml).toContain('https://instagram.com/maya.studio');
    expect(publicHtml).toContain('mailto:hi@maya.studio');
    expect(publicHtml).toContain('Powered by SprintDM');
    expect(publicHtml).toContain('href="https://sprintdm.site"');
    expect(publicHtml).toContain('aria-label="Instagram"');
    expect(publicHtml).toContain('https://sprintdm.site/@maya.studio');

    // Verify all 6 bespoke creator templates save and render their distinct layout + sprintdm.site footer
    const templateMarkers: Array<[string, string]> = [
      ['portrait', 'portrait-hero'],
      ['signature', 'data-layout="signature"'],
      ['vinyl', 'vinyl-num'],
      ['window', 'os-window'],
      ['lilac', 'lilac-frame'],
      ['zine', 'zine-stage'],
    ];

    for (const [preset, marker] of templateMarkers) {
      const tSave = await app.request('/api/bio', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({
          igAccountId: 'acct_pro',
          slug: 'maya.studio',
          displayName: 'Maya Studio',
          bioText: 'Creator workflows and templates',
          theme: { preset },
          links: [{ title: 'Starter Kit', url: 'https://maya.studio/kit', isActive: true }],
          socials: [{ platform: 'instagram', url: '@maya.studio', isActive: true }],
        }),
      });
      expect(tSave.status).toBe(200);

      const tHtmlRes = await app.request('/@maya.studio');
      expect(tHtmlRes.status).toBe(200);
      const tHtml = await tHtmlRes.text();
      expect(tHtml).toContain(marker);
      expect(tHtml).toContain('Starter Kit');
      expect(tHtml).toContain('Powered by SprintDM');
      expect(tHtml).toContain('sprintdm.site');
    }

    // Verify expanded social platforms (Facebook, WhatsApp phone, Pinterest, Snapchat, Vimeo, X, LinkedIn, Threads) normalize & render exact brand icons
    const expandedSocialsRes = await app.request('/api/bio', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        igAccountId: 'acct_pro',
        slug: 'maya.studio',
        displayName: 'Maya Studio',
        bioText: 'All creator channels',
        theme: { preset: 'signature' },
        links: [{ title: 'Booking', url: 'https://maya.studio/book', isActive: true }],
        socials: [
          { platform: 'facebook', url: 'maya.studio', isActive: true },
          { platform: 'whatsapp', url: '+1 555 123 4567', isActive: true },
          { platform: 'pinterest', url: '@mayastudio', isActive: true },
          { platform: 'snapchat', url: 'mayastudio', isActive: true },
          { platform: 'vimeo', url: 'mayastudio', isActive: true },
          { platform: 'x', url: '@mayastudio', isActive: true },
          { platform: 'linkedin', url: 'mayastudio', isActive: true },
          { platform: 'threads', url: '@mayastudio', isActive: true },
        ],
      }),
    });
    expect(expandedSocialsRes.status).toBe(200);

    const expandedHtmlRes = await app.request('/@maya.studio');
    expect(expandedHtmlRes.status).toBe(200);
    const expandedHtml = await expandedHtmlRes.text();
    expect(expandedHtml).toContain('https://facebook.com/maya.studio');
    expect(expandedHtml).toContain('https://wa.me/15551234567');
    expect(expandedHtml).toContain('https://pinterest.com/mayastudio');
    expect(expandedHtml).toContain('https://snapchat.com/add/mayastudio');
    expect(expandedHtml).toContain('https://vimeo.com/mayastudio');
    expect(expandedHtml).toContain('aria-label="WhatsApp"');
    expect(expandedHtml).toContain('aria-label="Pinterest"');
    expect(expandedHtml).toContain('aria-label="Snapchat"');
    expect(expandedHtml).toContain('aria-label="Vimeo"');
    expect(expandedHtml).toContain('M4 4l11.733 16h4.267l-11.733-16z');
  });

  it('blocks Google OAuth auto-linking into unverified pre-registered email accounts (P0-1)', async () => {
    const app = createApp(() => ({
      getDb: () => db,
      getConfig: () => config,
      getAdapters: () => adapters,
    }));

    // Attacker pre-registers victim email without verifying it
    const regRes = await app.request('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Attacker',
        email: 'victim@gmail.com',
        password: 'AttackerPassword123',
      }),
    });
    expect(regRes.status).toBe(201);

    // Real victim clicks Continue with Google (email_verified: true)
    const startRes = await app.request('/api/auth/google');
    const authUrl = new URL(startRes.headers.get('location')!);
    const state = authUrl.searchParams.get('state')!;
    const cookieHeader = startRes.headers.get('set-cookie')!.split(';')[0]!;

    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: 'g_tok_victim' }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            sub: 'google_victim_sub',
            email: 'victim@gmail.com',
            email_verified: true,
            name: 'Victim',
          }),
          { status: 200 },
        ),
      );

    const cbRes = await app.request(
      `/api/auth/google/callback?code=g_code_v&state=${encodeURIComponent(state)}`,
      { headers: { Cookie: cookieHeader } },
    );
    expect(cbRes.status).toBe(302);
    expect(cbRes.headers.get('location')).toContain(
      'error=google_email_conflict_unverified',
    );
    expect(cbRes.headers.get('set-cookie') ?? '').not.toContain('sprintdm_session=');

    const [row] = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.email, 'victim@gmail.com'));
    expect(row?.googleId).toBeNull();
    expect(row?.emailVerifiedAt).toBeNull();
  });

  it('ignores foreign/duplicate link IDs on PUT /api/bio without wiping caller links (P0-2)', async () => {
    const now = Date.now();
    await db.insert(schema.users).values({
      id: 'u_2',
      email: 'u2@sprintdm.site',
      name: 'User Two',
      plan: 'free',
      createdAt: now,
      updatedAt: now,
    });
    await db.insert(schema.igAccounts).values([
      {
        id: 'acct_u1',
        userId: 'u_1',
        igUserId: 'ig_u1',
        username: 'owner_one',
        accountType: 'CREATOR',
        accessTokenEncrypted: 'enc',
        tokenExpiresAt: now + 10000,
        lastRefreshedAt: now,
        isActive: 1,
        createdAt: now,
      },
      {
        id: 'acct_u2',
        userId: 'u_2',
        igUserId: 'ig_u2',
        username: 'owner_two',
        accountType: 'CREATOR',
        accessTokenEncrypted: 'enc',
        tokenExpiresAt: now + 10000,
        lastRefreshedAt: now,
        isActive: 1,
        createdAt: now,
      },
    ]);
    await db.insert(schema.linkInBioPages).values([
      {
        id: 'page_u1',
        userId: 'u_1',
        igAccountId: 'acct_u1',
        slug: 'owner_one',
        displayName: 'Owner One',
        bioText: '',
        themeJson: '{}',
        totalViews: 0,
        updatedAt: now,
      },
      {
        id: 'page_u2',
        userId: 'u_2',
        igAccountId: 'acct_u2',
        slug: 'owner_two',
        displayName: 'Owner Two',
        bioText: '',
        themeJson: '{}',
        totalViews: 0,
        updatedAt: now,
      },
    ]);
    await db.insert(schema.linkInBioLinks).values([
      {
        id: 'foreign_link_id',
        pageId: 'page_u2',
        title: 'User Two Secret Link',
        url: 'https://example.com/u2',
        sortOrder: 0,
        clicks: 42,
        isActive: 1,
      },
      {
        id: 'owned_link_id',
        pageId: 'page_u1',
        title: 'User One Original',
        url: 'https://example.com/u1',
        sortOrder: 0,
        clicks: 7,
        isActive: 1,
      },
    ]);

    const app = createApp(() => ({
      getDb: () => db,
      getConfig: () => config,
      getAdapters: () => adapters,
    }));
    const { signJwt } = await import('../lib/jwt.js');
    const u1Cookie = `sprintdm_session=${await signJwt('u_1', config.jwtSecret)}`;

    const putRes = await app.request('/api/bio', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: u1Cookie },
      body: JSON.stringify({
        igAccountId: 'acct_u1',
        slug: 'owner_one',
        displayName: 'Owner One',
        bioText: 'Updated bio',
        theme: { preset: 'ink' },
        links: [
          {
            id: 'owned_link_id',
            title: 'Kept Link',
            url: 'https://example.com/kept',
            isActive: true,
          },
          {
            id: 'owned_link_id',
            title: 'Duplicate ID Link',
            url: 'https://example.com/dup',
            isActive: true,
          },
          {
            id: 'foreign_link_id',
            title: 'Attempted Hijack',
            url: 'https://example.com/hijack',
            isActive: true,
          },
        ],
      }),
    });
    expect(putRes.status).toBe(200);

    const u1Links = await db
      .select()
      .from(schema.linkInBioLinks)
      .where(eq(schema.linkInBioLinks.pageId, 'page_u1'));
    expect(u1Links).toHaveLength(3);
    const kept = u1Links.find((l) => l.id === 'owned_link_id');
    expect(kept?.clicks).toBe(7);
    expect(u1Links.find((l) => l.id === 'foreign_link_id')).toBeUndefined();

    // User 2's link stays completely untouched
    const [u2Link] = await db
      .select()
      .from(schema.linkInBioLinks)
      .where(eq(schema.linkInBioLinks.id, 'foreign_link_id'));
    expect(u2Link?.pageId).toBe('page_u2');
    expect(u2Link?.clicks).toBe(42);
  });

  it('supports authenticated Google account linking and saves 20 bio links atomically', async () => {
    const app = createApp(() => ({
      getDb: () => db,
      getConfig: () => config,
      getAdapters: () => adapters,
    }));
    const { signJwt } = await import('../lib/jwt.js');
    const cookie = `sprintdm_session=${await signJwt('u_1', config.jwtSecret)}`;

    // 1. Mismatched Google email is rejected during authenticated linking
    const linkStart1 = await app.request('/api/auth/google?mode=link', {
      headers: { Cookie: cookie },
    });
    expect(linkStart1.status).toBe(302);
    const state1 = new URL(linkStart1.headers.get('location')!).searchParams.get('state')!;
    const nonce1 = linkStart1.headers.get('set-cookie')!.split(';')[0]!;
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: 'g_tok_m' }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            sub: 'g_sub_mismatch',
            email: 'different@gmail.com',
            email_verified: true,
          }),
          { status: 200 },
        ),
      );
    const mismatchRes = await app.request(
      `/api/auth/google/callback?code=c1&state=${encodeURIComponent(state1)}`,
      { headers: { Cookie: nonce1 } },
    );
    expect(mismatchRes.headers.get('location')).toContain('error=google_email_mismatch');

    // 2. Matching verified Google email links cleanly and sets emailVerifiedAt
    const linkStart2 = await app.request('/api/auth/google?mode=link', {
      headers: { Cookie: cookie },
    });
    const state2 = new URL(linkStart2.headers.get('location')!).searchParams.get('state')!;
    const nonce2 = linkStart2.headers.get('set-cookie')!.split(';')[0]!;
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: 'g_tok_ok' }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            sub: 'g_sub_u1',
            email: 'u1@sprintdm.site',
            email_verified: true,
          }),
          { status: 200 },
        ),
      );
    const linkedRes = await app.request(
      `/api/auth/google/callback?code=c2&state=${encodeURIComponent(state2)}`,
      { headers: { Cookie: nonce2 } },
    );
    expect(linkedRes.status).toBe(302);
    expect(linkedRes.headers.get('location')).toContain('/settings?google=linked');
    const [u1After] = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, 'u_1'));
    expect(u1After?.googleId).toBe('g_sub_u1');
    expect(u1After?.emailVerifiedAt).not.toBeNull();

    // 3. Save maximum 20 bio links atomically (row-by-row inserts stay under D1 100-param limit)
    const now = Date.now();
    await db.insert(schema.igAccounts).values({
      id: 'acct_20',
      userId: 'u_1',
      igUserId: 'ig_20',
      username: 'twenty_links',
      accountType: 'CREATOR',
      accessTokenEncrypted: 'enc',
      tokenExpiresAt: now + 10000,
      lastRefreshedAt: now,
      isActive: 1,
      createdAt: now,
    });
    const twentyLinks = Array.from({ length: 20 }, (_, i) => ({
      title: `Link ${i + 1}`,
      url: `https://example.com/item-${i + 1}`,
      isActive: true,
    }));
    const save20 = await app.request('/api/bio', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        igAccountId: 'acct_20',
        slug: 'twenty_links',
        displayName: 'Twenty Links',
        bioText: 'Max link count test',
        theme: { preset: 'ink' },
        links: twentyLinks,
        socials: [],
      }),
    });
    expect(save20.status).toBe(200);
    const get20 = await app.request('/api/bio?igAccountId=acct_20', {
      headers: { Cookie: cookie },
    });
    const get20Body = (await get20.json()) as { links: Array<{ title: string }> };
    expect(get20Body.links).toHaveLength(20);
  });
});
