import { describe, expect, it, vi, afterEach } from 'vitest';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { drizzle as drizzleBetterSqlite } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { eq } from 'drizzle-orm';
import { bioLinkItemSchema, dmButtonSchema } from '@sprintdm/shared';
import type { AppConfig, QueueJob, RuntimeAdapters } from '../adapters/types.js';
import { createApp } from '../app.js';
import { createSqliteDb } from '../db/index.js';
import {
  automationDeliveries,
  automationRules,
  capturedLeads,
  dataDeletionRequests,
  igAccounts,
  linkInBioPages,
  monthlyUsage,
  scheduledPosts,
  users,
} from '../db/schema.js';
import {
  encryptSecret,
  verifyAndParseMetaSignedRequest,
  verifyPassword,
} from '../lib/crypto.js';
import { assertRequiredSecrets } from '../lib/env-check.js';
import { signJwt } from '../lib/jwt.js';
import { processCommentEvent } from '../services/automation.js';

const migrationsFolder = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../db/migrations',
);

const TEST_ENC_KEY = btoa('12345678901234567890123456789012');

function createTestConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  return {
    runtimeTarget: 'vps',
    siteUrl: 'https://sprintdm.site',
    appUrl: 'https://app.sprintdm.site',
    apiUrl: 'https://api.sprintdm.site',
    jwtSecret: 'test-jwt-secret-long-enough-1234567890',
    tokenEncryptionKey: TEST_ENC_KEY,
    instagramAppId: 'ig_app',
    instagramAppSecret: 'ig_secret',
    metaAppId: 'meta_app',
    metaAppSecret: 'meta_secret',
    metaLoginConfigId: '',
    metaWebhookVerifyToken: 'verify_tok',
    metaOauthRedirectUri: 'https://api.sprintdm.site/api/ig/callback',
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
    googleRedirectUri: '',
    devLoginEnabled: false,
    ...overrides,
  };
}

function createHarness() {
  const sqlite = new Database(':memory:');
  sqlite.pragma('foreign_keys = ON');
  const db = createSqliteDb(sqlite);
  migrate(drizzleBetterSqlite(sqlite), { migrationsFolder });
  const cache = new Map<string, unknown>();
  const counters = new Map<string, number>();
  const queued: QueueJob[] = [];
  const config = createTestConfig();
  const adapters: RuntimeAdapters = {
    async enqueue(job) {
      queued.push(job);
    },
    async cacheGet<T>(key: string) {
      return (cache.get(key) as T) ?? null;
    },
    async cacheSet(key, value) {
      cache.set(key, value);
    },
    async cacheDelete(key) {
      cache.delete(key);
    },
    async incrementCounter(key) {
      const next = (counters.get(key) ?? 0) + 1;
      counters.set(key, next);
      return next;
    },
  };
  const app = createApp(() => ({
    getDb: () => db,
    getConfig: () => config,
    getAdapters: () => adapters,
  }));
  return { sqlite, db, config, adapters, app, queued };
}

async function signMetaRequest(
  payload: Record<string, unknown>,
  secret: string,
): Promise<string> {
  const toB64Url = (input: string | Uint8Array) => {
    const bytes =
      typeof input === 'string' ? new TextEncoder().encode(input) : input;
    let bin = '';
    for (const b of bytes) bin += String.fromCharCode(b);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  const encodedPayload = toB64Url(JSON.stringify(payload));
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
    new TextEncoder().encode(encodedPayload),
  );
  return `${toB64Url(new Uint8Array(sig))}.${encodedPayload}`;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('P2 & P3 production root fixes', () => {
  it('refuses DEV_LOGIN_ENABLED on https APP_URL (P2-2)', () => {
    expect(() =>
      assertRequiredSecrets(
        createTestConfig({ devLoginEnabled: true, appUrl: 'https://app.sprintdm.site' }),
      ),
    ).toThrow(/DEV_LOGIN_ENABLED/i);
    expect(() =>
      assertRequiredSecrets(
        createTestConfig({ devLoginEnabled: true, appUrl: 'http://localhost:5173' }),
      ),
    ).not.toThrow();
  });

  it('rejects malformed signed_request and invalid password hashes cleanly (P2-10, P2-11)', async () => {
    expect(await verifyAndParseMetaSignedRequest('!!!.@@@', 'meta_secret')).toBeNull();
    expect(await verifyAndParseMetaSignedRequest('a.b.c', 'meta_secret')).toBeNull();
    expect(
      await verifyPassword('secret123', 'pbkdf2_sha256$9999999$' + 'aa'.repeat(16) + '$' + 'bb'.repeat(32)),
    ).toBe(false);
    expect(
      await verifyPassword('secret123', 'pbkdf2_sha256$100000$nothex$' + 'bb'.repeat(32)),
    ).toBe(false);
    expect(
      await verifyPassword('secret123', 'pbkdf2_sha256$100000$abc$' + 'bb'.repeat(32)),
    ).toBe(false);
  });

  it('restricts dmButtonSchema and bioLinkItemSchema to http/https URLs (P2-6)', () => {
    expect(dmButtonSchema.safeParse({ title: 'Go', url: 'javascript:alert(1)' }).success).toBe(false);
    expect(dmButtonSchema.safeParse({ title: 'Go', url: 'data:text/html,hi' }).success).toBe(false);
    expect(dmButtonSchema.safeParse({ title: 'Go', url: 'https://sprintdm.site' }).success).toBe(true);
    expect(bioLinkItemSchema.safeParse({ title: 'Bad', url: 'ftp://example.com' }).success).toBe(false);
    expect(bioLinkItemSchema.safeParse({ title: 'Good', url: 'http://example.com' }).success).toBe(true);
  });

  it('persists Meta data-deletion confirmation codes and returns 404 for unknown codes (P2-8)', async () => {
    const { db, app, sqlite } = createHarness();
    try {
      const missingRes = await app.request('/deletion-status?code=del_unknown&format=json');
      expect(missingRes.status).toBe(404);
      expect(missingRes.headers.get('Access-Control-Allow-Origin')).toBe('https://sprintdm.site');

      const signed = await signMetaRequest({ user_id: 'ig_del_999' }, 'meta_secret');
      const form = new URLSearchParams({ signed_request: signed });
      const delRes = await app.request('/webhooks/meta/data-deletion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString(),
      });
      expect(delRes.status).toBe(200);
      const delBody = (await delRes.json()) as { confirmation_code: string };
      expect(delBody.confirmation_code).toMatch(/^del_/);

      const [row] = await db
        .select()
        .from(dataDeletionRequests)
        .where(eq(dataDeletionRequests.code, delBody.confirmation_code));
      expect(row?.status).toBe('completed');

      const statusRes = await app.request(
        `/deletion-status?code=${encodeURIComponent(delBody.confirmation_code)}&format=json`,
      );
      expect(statusRes.status).toBe(200);
      const statusBody = (await statusRes.json()) as { status: string; confirmation_code: string };
      expect(statusBody.status).toBe('completed');
      expect(statusBody.confirmation_code).toBe(delBody.confirmation_code);
    } finally {
      sqlite.close();
    }
  });

  it('refunds scheduled-post quota on delete, paginates leads, and enforces global email login limit (P2-1, P2-13, P2-15)', async () => {
    const { db, config, app, sqlite } = createHarness();
    try {
      const now = Date.now();
      const monthKey = new Date(now).toISOString().slice(0, 7);
      await db.insert(users).values({
        id: 'u1',
        email: 'creator@example.com',
        name: 'Creator',
        authProvider: 'email',
        plan: 'free',
        createdAt: now,
        updatedAt: now,
      });
      await db.insert(igAccounts).values({
        id: 'ig1',
        userId: 'u1',
        igUserId: 'ig_uid_1',
        username: 'creator',
        accountType: 'CREATOR',
        accessTokenEncrypted: await encryptSecret('tok', TEST_ENC_KEY),
        tokenMode: 'instagram',
        tokenExpiresAt: now + 86_400_000,
        lastRefreshedAt: now,
        isActive: 1,
        createdAt: now,
      });
      await db.insert(monthlyUsage).values({
        userId: 'u1',
        monthKey,
        dmsSent: 0,
        postsScheduled: 3,
      });
      await db.insert(scheduledPosts).values({
        id: 'sp1',
        userId: 'u1',
        igAccountId: 'ig1',
        mediaType: 'IMAGE',
        r2KeysJson: '[]',
        caption: 'test',
        scheduledAt: now + 3_600_000,
        status: 'scheduled',
        createdAt: now,
        updatedAt: now,
      });

      const jwt = await signJwt('u1', config.jwtSecret);
      const delRes = await app.request('/api/scheduler/sp1', {
        method: 'DELETE',
        headers: { Cookie: `sprintdm_session=${jwt}` },
      });
      expect(delRes.status).toBe(200);
      const [usage] = await db
        .select()
        .from(monthlyUsage)
        .where(eq(monthlyUsage.userId, 'u1'));
      expect(usage?.postsScheduled).toBe(2);

      for (let i = 0; i < 5; i++) {
        await db.insert(capturedLeads).values({
          id: `lead_${i}`,
          userId: 'u1',
          igAccountId: 'ig1',
          ruleId: null,
          senderIgsid: `s_${i}`,
          email: `lead${i}@example.com`,
          createdAt: now + i,
        });
      }
      const leadsRes = await app.request('/api/rules/leads?limit=2&offset=1', {
        headers: { Cookie: `sprintdm_session=${jwt}` },
      });
      expect(leadsRes.status).toBe(200);
      const leadsBody = (await leadsRes.json()) as {
        leads: unknown[];
        pagination: { total: number; hasMore: boolean };
      };
      expect(leadsBody.leads).toHaveLength(2);
      expect(leadsBody.pagination.total).toBe(5);
      expect(leadsBody.pagination.hasMore).toBe(true);

      const exportRes = await app.request('/api/rules/leads/export', {
        headers: {
          Cookie: `sprintdm_session=${jwt}`,
          Origin: 'https://app.sprintdm.site',
        },
      });
      expect(exportRes.status).toBe(200);
      expect(exportRes.headers.get('X-Total-Count')).toBe('5');
      expect(exportRes.headers.get('X-Truncated')).toBe('false');
      expect(exportRes.headers.get('Access-Control-Expose-Headers')).toContain(
        'X-Truncated',
      );

      // Sitemap honors is_indexable=1
      await db.insert(linkInBioPages).values([
        {
          id: 'p_yes',
          userId: 'u1',
          igAccountId: 'ig1',
          slug: 'indexed_creator',
          displayName: 'Indexed',
          bioText: 'Hello',
          isIndexable: 1,
          updatedAt: now,
        },
      ]);
      const sitemapRes = await app.request('/sitemap-creators.xml');
      expect(sitemapRes.status).toBe(200);
      expect(await sitemapRes.text()).toContain('indexed_creator');

      // Global per-email brute force protection across rotated IPs
      for (let i = 0; i < 30; i++) {
        await app.request('/api/auth/login', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-forwarded-for': `10.0.0.${i}`,
          },
          body: JSON.stringify({ email: 'victim@example.com', password: 'wrong' }),
        });
      }
      const blockedRes = await app.request('/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-forwarded-for': '203.0.113.99',
        },
        body: JSON.stringify({ email: 'victim@example.com', password: 'wrong' }),
      });
      expect(blockedRes.status).toBe(429);
    } finally {
      sqlite.close();
    }
  });

  it('sets reminderStatus=skipped_window for comment private replies (P2-4)', async () => {
    const { db, config, adapters, sqlite } = createHarness();
    try {
      const now = Date.now();
      await db.insert(users).values({
        id: 'u2',
        email: 'c2@example.com',
        name: 'C2',
        authProvider: 'email',
        plan: 'lifetime',
        createdAt: now,
        updatedAt: now,
      });
      await db.insert(igAccounts).values({
        id: 'ig2',
        userId: 'u2',
        igUserId: 'ig_uid_2',
        username: 'c2',
        accountType: 'CREATOR',
        accessTokenEncrypted: await encryptSecret('tok2', TEST_ENC_KEY),
        tokenMode: 'instagram',
        tokenExpiresAt: now + 86_400_000,
        lastRefreshedAt: now,
        isActive: 1,
        createdAt: now,
      });
      await db.insert(automationRules).values({
        id: 'r_comment',
        userId: 'u2',
        igAccountId: 'ig2',
        name: 'Comment Reminder Rule',
        triggerType: 'comment',
        targetScope: 'all_media',
        matchType: 'any',
        keywordsJson: '[]',
        publicRepliesJson: '[]',
        dmText: 'Here is your link!',
        dmButtonsJson: JSON.stringify([{ title: 'Open', url: 'https://example.com' }]),
        reminderEnabled: 1,
        reminderDelayMinutes: 30,
        isEnabled: 1,
        createdAt: now,
        updatedAt: now,
      });

      vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        new Response(JSON.stringify({ message_id: 'm1', recipient_id: 'rec_1' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

      await processCommentEvent(db, config, adapters, {
        igUserId: 'ig_uid_2',
        commentId: 'cmt_1',
        mediaId: 'med_1',
        commenterId: 'rec_1',
        commenterUsername: 'fan',
        text: 'hello',
      });

      const deliveries = await db.select().from(automationDeliveries);
      expect(deliveries).toHaveLength(1);
      expect(deliveries[0]?.reminderStatus).toBe('skipped_window');
    } finally {
      sqlite.close();
    }
  });
});
