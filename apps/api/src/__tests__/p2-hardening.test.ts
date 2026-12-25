import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { createSqliteDb, schema } from '../db/index.js';
import type { AppConfig, QueueJob, RuntimeAdapters } from '../adapters/types.js';
import { createApp } from '../app.js';
import { encryptSecret } from '../lib/crypto.js';
import { processCommentEvent } from '../services/automation.js';
import { completeInstagramOAuth } from '../services/meta-oauth.js';

const TEST_KEY = 'MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=';

function setupDb() {
  const sqlite = new Database(':memory:');
  sqlite.pragma('foreign_keys = ON');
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

function testConfig(overrides?: Partial<AppConfig>): AppConfig {
  return {
    runtimeTarget: 'vps',
    siteUrl: 'https://sprintdm.site',
    appUrl: 'http://localhost:5173',
    apiUrl: 'http://localhost:8787',
    jwtSecret: 'test-jwt-secret-that-is-32-chars-minimum',
    tokenEncryptionKey: TEST_KEY,
    instagramAppId: 'ig_app_1',
    instagramAppSecret: 'ig_secret_1',
    metaAppId: 'meta_1',
    metaAppSecret: 'meta_secret_1',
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
    ...overrides,
  };
}

function createTrackingAdapters() {
  const cache = new Map<string, unknown>();
  const counters = new Map<string, number>();
  const enqueued: QueueJob[] = [];
  const adapters: RuntimeAdapters = {
    async enqueue(job: QueueJob) {
      enqueued.push(job);
    },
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
  return { adapters, enqueued, cache };
}

async function signMetaPayload(body: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(body),
  );
  const hex = Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `sha256=${hex}`;
}

async function signMetaSignedRequest(
  payloadObj: Record<string, unknown>,
  secret: string,
): Promise<string> {
  const toB64Url = (bytes: Uint8Array) =>
    btoa(String.fromCharCode(...bytes))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
  const payloadB64 = toB64Url(
    new TextEncoder().encode(JSON.stringify(payloadObj)),
  );
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = new Uint8Array(
    await crypto.subtle.sign(
      'HMAC',
      key,
      new TextEncoder().encode(payloadB64),
    ),
  );
  return `${toB64Url(sig)}.${payloadB64}`;
}

describe('P2 production hardening suite', () => {
  let db: ReturnType<typeof setupDb>;
  let config: AppConfig;
  let tracking: ReturnType<typeof createTrackingAdapters>;

  beforeEach(() => {
    db = setupDb();
    config = testConfig();
    tracking = createTrackingAdapters();
    vi.restoreAllMocks();
  });

  function makeApp() {
    return createApp(() => ({
      getDb: () => db,
      getConfig: () => config,
      getAdapters: () => tracking.adapters,
    }));
  }

  it('revokes active JWTs on logout via token_version (P2-01)', async () => {
    const app = makeApp();
    const regRes = await app.request('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Session User',
        email: 'sess@sprintdm.site',
        password: 'Password1234!',
      }),
    });
    expect(regRes.status).toBe(201);
    const cookieHeader = regRes.headers.get('set-cookie')!.split(';')[0]!;

    const meBefore = await app.request('/api/auth/me', {
      headers: { Cookie: cookieHeader },
    });
    expect(meBefore.status).toBe(200);

    const logoutRes = await app.request('/api/auth/logout', {
      method: 'POST',
      headers: { Cookie: cookieHeader },
    });
    expect(logoutRes.status).toBe(200);

    // Replaying the old stolen JWT after logout must now be rejected.
    const meAfter = await app.request('/api/auth/me', {
      headers: { Cookie: cookieHeader },
    });
    expect(meAfter.status).toBe(401);

    // Logging back in issues a token matching the incremented token_version.
    const loginRes = await app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'sess@sprintdm.site',
        password: 'Password1234!',
      }),
    });
    expect(loginRes.status).toBe(200);
    const newCookie = loginRes.headers.get('set-cookie')!.split(';')[0]!;
    const meReauthed = await app.request('/api/auth/me', {
      headers: { Cookie: newCookie },
    });
    expect(meReauthed.status).toBe(200);
  });

  it('rejects chunked webhook payloads > 1MB and deduplicates replays + postback fallback mids (P2-03)', async () => {
    const app = makeApp();

    // Chunked stream > 1MB without Content-Length
    const bigStream = new ReadableStream({
      start(controller) {
        const chunk = new Uint8Array(600_000).fill(65);
        controller.enqueue(chunk);
        controller.enqueue(chunk);
        controller.close();
      },
    });
    const bigReq = new Request('http://localhost/webhooks/meta', {
      method: 'POST',
      body: bigStream,
      duplex: 'half',
    } as RequestInit);
    const bigRes = await app.request(bigReq);
    expect(bigRes.status).toBe(413);

    // Replay dedup + deterministic fallback postback mid
    const payload = JSON.stringify({
      object: 'instagram',
      entry: [
        {
          id: 'ig_999',
          changes: [
            {
              field: 'comments',
              value: {
                id: 'comment_replay_1',
                text: 'guide',
                from: { id: 'fan_1', username: 'fan1' },
                media: { id: 'm_1' },
              },
            },
          ],
          messaging: [
            {
              sender: { id: 'igsid_1' },
              postback: { payload: 'FOLLOW_GATE:rule_1:c_1' },
            },
          ],
        },
      ],
    });
    const sig = await signMetaPayload(payload, config.metaAppSecret);

    const first = await app.request('/webhooks/meta', {
      method: 'POST',
      headers: { 'x-hub-signature-256': sig },
      body: payload,
    });
    expect(first.status).toBe(200);
    expect(tracking.enqueued.length).toBe(2);
    expect(String(tracking.enqueued[1]!.payload.mid)).toMatch(/^pb_[a-f0-9]{24}$/);

    // Second identical webhook is dropped at ingress
    const second = await app.request('/webhooks/meta', {
      method: 'POST',
      headers: { 'x-hub-signature-256': sig },
      body: payload,
    });
    expect(second.status).toBe(200);
    expect(tracking.enqueued.length).toBe(2);
  });

  it('deactivates account on Meta 190 error, skips corrupt rules, routes by tokenMode, and checks active flag on cache hit (P2-04/06/07/10)', async () => {
    const now = Date.now();
    await db.insert(schema.users).values({
      id: 'u_auto',
      name: 'Auto User',
      plan: 'free',
      createdAt: now,
      updatedAt: now,
    });
    const encToken = await encryptSecret('tok_valid', TEST_KEY);
    await db.insert(schema.igAccounts).values({
      id: 'acct_auto',
      userId: 'u_auto',
      igUserId: 'ig_auto_1',
      username: 'autouser',
      accountType: 'CREATOR',
      accessTokenEncrypted: encToken,
      tokenMode: 'unified',
      tokenExpiresAt: now + 86_400_000,
      lastRefreshedAt: now,
      isActive: 1,
      createdAt: now,
    });
    // One corrupt rule + one valid rule
    await db.insert(schema.automationRules).values([
      {
        id: 'rule_corrupt',
        userId: 'u_auto',
        igAccountId: 'acct_auto',
        name: 'Corrupt',
        triggerType: 'comment',
        mediaId: 'm_1',
        matchType: 'contains',
        keywordsJson: '{NOT_JSON',
        publicRepliesJson: '[]',
        dmText: 'Broken',
        dmButtonsJson: '[]',
        isEnabled: 1,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'rule_good',
        userId: 'u_auto',
        igAccountId: 'acct_auto',
        name: 'Good',
        triggerType: 'comment',
        mediaId: 'm_1',
        matchType: 'contains',
        keywordsJson: JSON.stringify(['guide']),
        publicRepliesJson: '[]',
        dmText: 'Here it is',
        dmButtonsJson: '[]',
        isEnabled: 1,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ error: { code: 190, message: 'Invalid OAuth access token.' } }),
          { status: 400 },
        ),
      );

    await processCommentEvent(db, config, tracking.adapters, {
      igUserId: 'ig_auto_1',
      commentId: 'c_190',
      mediaId: 'm_1',
      commenterId: 'fan_9',
      text: 'guide',
    });

    // tokenMode='unified' must route to graph.facebook.com even when config.metaLoginConfigId is ''
    expect(String(fetchSpy.mock.calls[0]![0])).toContain('https://graph.facebook.com/');

    const [acct] = await db
      .select()
      .from(schema.igAccounts)
      .where(eq(schema.igAccounts.id, 'acct_auto'));
    expect(acct?.isActive).toBe(0);

    // Even if cache still held a stale context, deactivated account must not fire
    tracking.cache.set('acct_ctx:ig_auto_1', {
      igAccountId: 'acct_auto',
      userId: 'u_auto',
      igUserId: 'ig_auto_1',
      username: 'autouser',
      plan: 'free',
      tokenMode: 'unified',
      accessTokenEncrypted: encToken,
      rules: [],
    });
    await processCommentEvent(db, config, tracking.adapters, {
      igUserId: 'ig_auto_1',
      commentId: 'c_after_deact',
      mediaId: 'm_1',
      commenterId: 'fan_9',
      text: 'guide',
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(tracking.cache.has('acct_ctx:ig_auto_1')).toBe(false);
  });

  it('enforces recipient limit on account transfer, cascades userId, and ignores inactive accounts in limit check (P2-08/09)', async () => {
    const now = Date.now();
    await db.insert(schema.users).values([
      { id: 'u_old', name: 'Old', plan: 'free', createdAt: now, updatedAt: now },
      { id: 'u_new', name: 'New', plan: 'free', createdAt: now, updatedAt: now },
    ]);
    await db.insert(schema.igAccounts).values([
      {
        id: 'acct_old',
        userId: 'u_old',
        igUserId: 'ig_transfer_1',
        username: 'creator_x',
        accountType: 'CREATOR',
        accessTokenEncrypted: 'enc',
        tokenMode: 'instagram',
        tokenExpiresAt: now + 10000,
        lastRefreshedAt: now,
        isActive: 1,
        createdAt: now,
      },
      // Inactive account on u_new must not block u_new from claiming 1 active account
      {
        id: 'acct_new_inactive',
        userId: 'u_new',
        igUserId: 'ig_inactive_1',
        username: 'old_inactive',
        accountType: 'CREATOR',
        accessTokenEncrypted: 'enc',
        tokenMode: 'instagram',
        tokenExpiresAt: now + 10000,
        lastRefreshedAt: now,
        isActive: 0,
        createdAt: now,
      },
    ]);
    await db.insert(schema.automationRules).values({
      id: 'rule_t1',
      userId: 'u_old',
      igAccountId: 'acct_old',
      name: 'Transfer rule',
      triggerType: 'comment',
      mediaId: 'm1',
      matchType: 'contains',
      keywordsJson: '["hi"]',
      publicRepliesJson: '[]',
      dmText: 'Hello',
      dmButtonsJson: '[]',
      isEnabled: 1,
      createdAt: now,
      updatedAt: now,
    });

    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: 'short_tok' }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: 'long_tok', expires_in: 5184000 }), {
          status: 200,
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ user_id: 'ig_transfer_1', username: 'creator_x' }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true }), { status: 200 }),
      );

    await completeInstagramOAuth(db, config, tracking.adapters, 'code_1', 'u_new');

    const [acct] = await db
      .select()
      .from(schema.igAccounts)
      .where(eq(schema.igAccounts.id, 'acct_old'));
    expect(acct?.userId).toBe('u_new');

    const [rule] = await db
      .select()
      .from(schema.automationRules)
      .where(eq(schema.automationRules.id, 'rule_t1'));
    expect(rule?.userId).toBe('u_new');
  });

  it('handles bio slug conflict with 409, filters bot views, protects scheduler internals & publishing deletes (N1/N2/P2-13/14/24)', async () => {
    const app = makeApp();

    // Register two users
    const r1 = await app.request('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'User One',
        email: 'one@sprintdm.site',
        password: 'Password1234!',
      }),
    });
    const r2 = await app.request('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'User Two',
        email: 'two@sprintdm.site',
        password: 'Password1234!',
      }),
    });
    const { userId: u1 } = (await r1.json()) as { userId: string };
    const { userId: u2 } = (await r2.json()) as { userId: string };
    const c1 = r1.headers.get('set-cookie')!.split(';')[0]!;
    const c2 = r2.headers.get('set-cookie')!.split(';')[0]!;

    const now = Date.now();
    await db.insert(schema.igAccounts).values([
      {
        id: 'a1',
        userId: u1,
        igUserId: 'ig1',
        username: 'one',
        accountType: 'CREATOR',
        accessTokenEncrypted: 'enc',
        tokenMode: 'instagram',
        tokenExpiresAt: now + 10000,
        lastRefreshedAt: now,
        isActive: 1,
        createdAt: now,
      },
      {
        id: 'a2',
        userId: u2,
        igUserId: 'ig2',
        username: 'two',
        accountType: 'CREATOR',
        accessTokenEncrypted: 'enc',
        tokenMode: 'instagram',
        tokenExpiresAt: now + 10000,
        lastRefreshedAt: now,
        isActive: 1,
        createdAt: now,
      },
    ]);
    await db.insert(schema.linkInBioPages).values({
      id: 'p1',
      userId: u1,
      igAccountId: 'a1',
      slug: 'taken_slug',
      displayName: 'One',
      bioText: '',
      themeJson: '{}',
      totalViews: 0,
      updatedAt: now,
    });

    // CORS preflight on /api/* must succeed cleanly (never 500 on immutable response headers)
    const preflightRes = await app.request('/api/bio', {
      method: 'OPTIONS',
      headers: {
        Origin: 'http://localhost:5173',
        'Access-Control-Request-Method': 'PUT',
      },
    });
    expect(preflightRes.status).toBe(204);
    expect(preflightRes.headers.get('access-control-allow-origin')).toBe(
      'http://localhost:5173',
    );
    expect(preflightRes.headers.get('x-robots-tag')).toBe('noindex, nofollow');

    // N1: claiming taken slug returns 409, never 500
    const conflictRes = await app.request('/api/bio', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: c2 },
      body: JSON.stringify({
        igAccountId: 'a2',
        slug: 'taken_slug',
        displayName: 'Two',
        bioText: '',
        links: [],
      }),
    });
    expect(conflictRes.status).toBe(409);

    // P2-24: bot UA does not increment views, human visit increments once per day/IP
    const emptyBotRes = await app.request('/@taken_slug', {
      headers: { 'User-Agent': 'facebookexternalhit/1.1' },
    });
    expect(emptyBotRes.status).toBe(200);
    // Blank creator pages with no bio/links/socials are marked noindex
    expect(emptyBotRes.headers.get('x-robots-tag')).toBe('noindex, nofollow');
    let [page] = await db
      .select()
      .from(schema.linkInBioPages)
      .where(eq(schema.linkInBioPages.id, 'p1'));
    expect(page?.totalViews).toBe(0);

    await app.request('/@taken_slug', {
      headers: { 'User-Agent': 'Mozilla/5.0', 'cf-connecting-ip': '203.0.113.5' },
    });
    await app.request('/@taken_slug', {
      headers: { 'User-Agent': 'Mozilla/5.0', 'cf-connecting-ip': '203.0.113.5' },
    });
    [page] = await db
      .select()
      .from(schema.linkInBioPages)
      .where(eq(schema.linkInBioPages.id, 'p1'));
    expect(page?.totalViews).toBe(1);

    // Populated bio page appears in /sitemap-creators.xml while empty page is excluded
    await db
      .update(schema.linkInBioPages)
      .set({ bioText: 'Creator links', isIndexable: 1 })
      .where(eq(schema.linkInBioPages.id, 'p1'));
    const sitemapRes = await app.request('/sitemap-creators.xml');
    expect(sitemapRes.status).toBe(200);
    expect(await sitemapRes.text()).toContain('https://sprintdm.site/@taken_slug');

    // N2, P2-13, P2-14: scheduler GET hides internals, DELETE publishing=409, upload cleanup checks ownership & references
    const attachedKey = `uploads/${u1}/file1.jpg`;
    await db.insert(schema.scheduledPosts).values({
      id: 'sp_1',
      userId: u1,
      igAccountId: 'a1',
      mediaType: 'IMAGE',
      r2KeysJson: JSON.stringify([attachedKey]),
      caption: 'hi',
      scheduledAt: now + 60_000,
      status: 'publishing',
      metaCreationId: 'meta_secret_1',
      createdAt: now,
      updatedAt: now,
    });

    const listRes = await app.request('/api/scheduler', {
      headers: { Cookie: c1 },
    });
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as { posts: Array<Record<string, unknown>> };
    expect(listBody.posts[0]).not.toHaveProperty('r2KeysJson');
    expect(listBody.posts[0]).not.toHaveProperty('metaCreationId');
    expect(listBody.posts[0]).not.toHaveProperty('userId');
    expect(listBody.posts[0]?.mediaUrls).toEqual([
      `https://media.sprintdm.site/${attachedKey}`,
    ]);

    await db.insert(schema.scheduledPosts).values({
      id: 'sp_pub',
      userId: u1,
      igAccountId: 'a1',
      mediaType: 'IMAGE',
      r2KeysJson: JSON.stringify([`uploads/${u1}/published.jpg`]),
      caption: 'done',
      scheduledAt: now - 60_000,
      status: 'published',
      igMediaId: 'ig_media_1',
      createdAt: now,
      updatedAt: now,
    });
    const listRes2 = await app.request('/api/scheduler', {
      headers: { Cookie: c1 },
    });
    expect(listRes2.status).toBe(200);
    const listBody2 = (await listRes2.json()) as {
      posts: Array<{ id: string; mediaUrls: string[] }>;
    };
    const pubPost = listBody2.posts.find((p) => p.id === 'sp_pub');
    expect(pubPost?.mediaUrls).toEqual([]);

    const delPubRes = await app.request('/api/scheduler/sp_1', {
      method: 'DELETE',
      headers: { Cookie: c1 },
    });
    expect(delPubRes.status).toBe(409);

    const delAttachedUpload = await app.request(
      `/api/scheduler/uploads?key=${encodeURIComponent(attachedKey)}`,
      { method: 'DELETE', headers: { Cookie: c1 } },
    );
    expect(delAttachedUpload.status).toBe(409);

    const delUnattachedUpload = await app.request(
      `/api/scheduler/uploads?key=${encodeURIComponent(`uploads/${u1}/orphan.jpg`)}`,
      { method: 'DELETE', headers: { Cookie: c1 } },
    );
    expect(delUnattachedUpload.status).toBe(200);
  });

  it('completes data deletion & deauthorize across all child tables and serves expanded legal docs (P2-22/25)', async () => {
    const app = makeApp();
    const now = Date.now();
    await db.insert(schema.users).values({
      id: 'u_ig_only',
      name: 'IG Creator',
      authProvider: 'instagram',
      plan: 'free',
      createdAt: now,
      updatedAt: now,
    });
    await db.insert(schema.igAccounts).values({
      id: 'acct_del',
      userId: 'u_ig_only',
      igUserId: '17841400009999',
      username: 'ig_del',
      accountType: 'CREATOR',
      accessTokenEncrypted: 'enc',
      tokenMode: 'instagram',
      tokenExpiresAt: now + 10000,
      lastRefreshedAt: now,
      isActive: 1,
      createdAt: now,
    });
    await db.insert(schema.dailyAnalytics).values({
      date: '2026-12-13',
      userId: 'u_ig_only',
      igAccountId: 'acct_del',
      ruleId: 'r1',
      dmsSent: 5,
    });
    await db.insert(schema.recentActivityLogs).values({
      id: 'log_del',
      userId: 'u_ig_only',
      igAccountId: 'acct_del',
      eventType: 'comment_dm',
      status: 'sent',
      createdAt: now,
    });
    await db.insert(schema.monthlyUsage).values({
      userId: 'u_ig_only',
      monthKey: '2026-12',
      dmsSent: 5,
      postsScheduled: 0,
    });

    const signedRequest = await signMetaSignedRequest(
      { user_id: '17841400009999', algorithm: 'HMAC-SHA256' },
      config.metaAppSecret,
    );
    const form = new URLSearchParams({ signed_request: signedRequest });
    const delRes = await app.request('/webhooks/meta/data-deletion', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    });
    expect(delRes.status).toBe(200);
    const delBody = (await delRes.json()) as { url: string; confirmation_code: string };
    expect(delBody.url).toBe(
      `http://localhost:8787/deletion-status?code=${delBody.confirmation_code}`,
    );

    const statusHtmlRes = await app.request(
      `/deletion-status?code=${encodeURIComponent(delBody.confirmation_code)}`,
    );
    expect(statusHtmlRes.status).toBe(200);
    expect(statusHtmlRes.headers.get('x-robots-tag')).toBe('noindex, nofollow');
    expect(await statusHtmlRes.text()).toContain(delBody.confirmation_code);

    const statusJsonRes = await app.request(
      `/deletion-status?code=${encodeURIComponent(delBody.confirmation_code)}`,
      { headers: { Accept: 'application/json' } },
    );
    expect(statusJsonRes.status).toBe(200);
    expect(((await statusJsonRes.json()) as { status: string }).status).toBe('completed');

    expect((await db.select().from(schema.igAccounts)).length).toBe(0);
    expect((await db.select().from(schema.dailyAnalytics)).length).toBe(0);
    expect((await db.select().from(schema.recentActivityLogs)).length).toBe(0);
    expect((await db.select().from(schema.monthlyUsage)).length).toBe(0);
    expect((await db.select().from(schema.users)).length).toBe(0);

    const deauthRes = await app.request('/webhooks/meta/deauthorize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    });
    expect(deauthRes.status).toBe(200);

    const privRes = await app.request('/privacy', {
      headers: { Host: 'api.sprintdm.site' },
    });
    expect(privRes.headers.get('x-robots-tag')).toBe('noindex, nofollow');
    const privHtml = await privRes.text();
    expect(privHtml).toContain('Data Retention');
    expect(privHtml).toContain('Sub-Processors');
    expect(privHtml).toContain('https://sprintdm.site/privacy');
    const termsHtml = await (await app.request('/terms')).text();
    expect(termsHtml).toContain('Acceptable Use');
  });
});
