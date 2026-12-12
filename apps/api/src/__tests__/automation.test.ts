import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createSqliteDb, schema } from '../db/index.js';
import type { AppConfig, QueueJob, RuntimeAdapters } from '../adapters/types.js';
import { encryptSecret } from '../lib/crypto.js';
import {
  processCommentEvent,
  processFollowGatePostback,
  processMessagingTextEvent,
} from '../services/automation.js';
import { completeInstagramOAuth } from '../services/meta-oauth.js';
import { eq } from 'drizzle-orm';

const TEST_KEY = 'MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=';

function createTestConfig(): AppConfig {
  return {
    runtimeTarget: 'vps',
    appUrl: 'http://localhost:5173',
    apiUrl: 'http://localhost:8787',
    publicBioBaseUrl: 'http://localhost:8787/u',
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
    async enqueue(_job: QueueJob) {},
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

describe('automation engine integration', () => {
  let db: ReturnType<typeof setupInMemoryDb>;
  let config: AppConfig;
  let adapters: RuntimeAdapters;

  beforeEach(() => {
    db = setupInMemoryDb();
    config = createTestConfig();
    adapters = createTestAdapters();
    vi.restoreAllMocks();
  });

  async function seedUserAndRule(opts: {
    plan: 'free' | 'lifetime';
    requireFollowGate?: boolean;
    triggerType?: 'comment' | 'story_reply' | 'dm_keyword';
  }) {
    const now = Date.now();
    await db.insert(schema.users).values({
      id: 'user_1',
      email: 'creator@sprintdm.site',
      name: 'Creator',
      plan: opts.plan,
      createdAt: now,
      updatedAt: now,
    });
    const encToken = await encryptSecret('ig_access_token_xyz', TEST_KEY);
    await db.insert(schema.igAccounts).values({
      id: 'acct_1',
      userId: 'user_1',
      igUserId: 'ig_999',
      username: 'creator_handle',
      accountType: 'CREATOR',
      accessTokenEncrypted: encToken,
      tokenExpiresAt: now + 86400_000,
      lastRefreshedAt: now,
      isActive: 1,
      createdAt: now,
    });
    await db.insert(schema.automationRules).values({
      id: 'rule_1',
      userId: 'user_1',
      igAccountId: 'acct_1',
      name: 'Send Guide',
      triggerType: opts.triggerType ?? 'comment',
      mediaId: opts.triggerType === 'comment' || !opts.triggerType ? 'media_1' : null,
      matchType: 'contains',
      keywordsJson: JSON.stringify(['guide', 'link']),
      publicRepliesJson: JSON.stringify(['Sent! Check DM 👇']),
      dmText: 'Here is your free guide!',
      dmButtonsJson: JSON.stringify([
        { title: 'Download Guide', url: 'https://sprintdm.site/guide' },
      ]),
      requireFollowGate: opts.requireFollowGate ? 1 : 0,
      followGatePrompt: 'Tap below to verify you follow me!',
      notFollowingMessage: 'Please follow first and retry!',
      isEnabled: 1,
      createdAt: now,
      updatedAt: now,
    });
  }

  it('drops non-matching comments without writing analytics or calling Meta', async () => {
    await seedUserAndRule({ plan: 'free' });
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    await processCommentEvent(db, config, adapters, {
      igUserId: 'ig_999',
      commentId: 'c_1',
      mediaId: 'media_1',
      commenterId: 'fan_1',
      commenterUsername: 'fan_user',
      text: 'Nice video bro!',
    });

    expect(fetchSpy).not.toHaveBeenCalled();
    const analytics = await db.select().from(schema.dailyAnalytics);
    expect(analytics.length).toBe(0);
  });

  it('replies publicly + sends DM with Free footer & deduplicates retries', async () => {
    await seedUserAndRule({ plan: 'free' });
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ id: 'ok' }), { status: 200 }));

    await processCommentEvent(db, config, adapters, {
      igUserId: 'ig_999',
      commentId: 'c_match_1',
      mediaId: 'media_1',
      commenterId: 'fan_2',
      commenterUsername: 'fan_two',
      text: 'Send GUIDE please!',
    });

    // Duplicate retry for same commentId
    await processCommentEvent(db, config, adapters, {
      igUserId: 'ig_999',
      commentId: 'c_match_1',
      mediaId: 'media_1',
      commenterId: 'fan_2',
      commenterUsername: 'fan_two',
      text: 'Send GUIDE please!',
    });

    // 1 public reply + 1 private DM (not 4!)
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    const dmCall = fetchSpy.mock.calls[1]!;
    const dmBody = JSON.parse(dmCall[1]?.body as string);
    expect(dmBody.recipient.comment_id).toBe('c_match_1');
    expect(dmBody.message.attachment.payload.elements[0].title).toContain(
      'Sent via SprintDM',
    );

    const [usage] = await db.select().from(schema.monthlyUsage);
    expect(usage?.dmsSent).toBe(1);
  });

  it('enforces Free tier 2,500 DMs/month limit', async () => {
    await seedUserAndRule({ plan: 'free' });
    const monthKey = new Date().toISOString().slice(0, 7);
    await db.insert(schema.monthlyUsage).values({
      userId: 'user_1',
      monthKey,
      dmsSent: 2500,
      postsScheduled: 0,
    });

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    await processCommentEvent(db, config, adapters, {
      igUserId: 'ig_999',
      commentId: 'c_over_quota',
      mediaId: 'media_1',
      commenterId: 'fan_3',
      text: 'guide',
    });

    expect(fetchSpy).not.toHaveBeenCalled();
    const [log] = await db.select().from(schema.recentActivityLogs);
    expect(log?.status).toBe('skipped_quota');
  });

  it('handles 2-step Follow-Gate pass and fail cleanly on Lifetime plan', async () => {
    await seedUserAndRule({ plan: 'lifetime', requireFollowGate: true });

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      // 1. Public reply
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: 'r1' }), { status: 200 }))
      // 2. Follow-Gate Step 1 Postback prompt
      .mockResolvedValueOnce(new Response(JSON.stringify({ message_id: 'm1' }), { status: 200 }))
      // 3. Follow check -> false
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ is_user_follow_business: false, username: 'fan_x' }), { status: 200 }),
      )
      // 4. Not-following nudge DM
      .mockResolvedValueOnce(new Response(JSON.stringify({ message_id: 'm2' }), { status: 200 }))
      // 5. Retry follow check -> true
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ is_user_follow_business: true, username: 'fan_x' }), { status: 200 }),
      )
      // 6. Unlocked reward DM
      .mockResolvedValueOnce(new Response(JSON.stringify({ message_id: 'm3' }), { status: 200 }));

    await processCommentEvent(db, config, adapters, {
      igUserId: 'ig_999',
      commentId: 'c_fg_1',
      mediaId: 'media_1',
      commenterId: 'fan_fg',
      text: 'link',
    });

    await processFollowGatePostback(db, config, adapters, {
      igUserId: 'ig_999',
      senderIgsid: 'igsid_123',
      payload: 'FOLLOW_GATE:rule_1:c_fg_1',
      mid: 'mid_1',
    });

    await processFollowGatePostback(db, config, adapters, {
      igUserId: 'ig_999',
      senderIgsid: 'igsid_123',
      payload: 'FOLLOW_GATE:rule_1:c_fg_1',
      mid: 'mid_2',
    });

    expect(fetchSpy).toHaveBeenCalledTimes(6);
    const [stats] = await db
      .select()
      .from(schema.dailyAnalytics)
      .where(eq(schema.dailyAnalytics.ruleId, 'rule_1'));
    expect(stats?.followGatePrompts).toBe(1);
    expect(stats?.followGatePassed).toBe(1);
  });

  it('triggers DM automatically on Story Reply events', async () => {
    await seedUserAndRule({ plan: 'lifetime', triggerType: 'story_reply' });
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ message_id: 'm_story' }), { status: 200 }));

    await processMessagingTextEvent(db, config, adapters, {
      igUserId: 'ig_999',
      senderIgsid: 'igsid_story_fan',
      mid: 'mid_story_1',
      text: 'link please!',
      isStoryReply: true,
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const body = JSON.parse(fetchSpy.mock.calls[0]![1]?.body as string);
    expect(body.recipient.id).toBe('igsid_story_fan');
  });

  it('completes Unified Login OAuth via graph.facebook.com and creates ig_account + Link-in-Bio', async () => {
    const unifiedConfig: AppConfig = {
      ...config,
      metaLoginConfigId: 'cfg_12345',
    };

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      // 1. oauth/access_token
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: 'suat_token_abc' }), {
          status: 200,
        }),
      )
      // 2. /me/assigned_instagram_accounts (empty to verify debug_token fallback)
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: [] }), { status: 200 }),
      )
      // 3. /debug_token returning granular_scopes target_ids
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              granular_scopes: [
                { scope: 'instagram_basic', target_ids: ['17841400999888'] },
              ],
            },
          }),
          { status: 200 },
        ),
      )
      // 4. /{targetId}?fields=id,username,profile_picture_url
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: '17841400999888',
            username: 'unified_creator',
          }),
          { status: 200 },
        ),
      )
      // 5. /{igUserId}/subscribed_apps
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true }), { status: 200 }),
      );

    const res = await completeInstagramOAuth(
      db,
      unifiedConfig,
      adapters,
      'auth_code_123#_',
    );

    expect(res.username).toBe('unified_creator');
    expect(fetchSpy).toHaveBeenCalledTimes(5);
    expect(String(fetchSpy.mock.calls[0]![0])).toContain(
      'https://graph.facebook.com/v21.0/oauth/access_token',
    );
    const [acct] = await db.select().from(schema.igAccounts);
    expect(acct?.igUserId).toBe('17841400999888');
    const [bio] = await db.select().from(schema.linkInBioPages);
    expect(bio?.slug).toBe('unified_creator');
  });

  it('logs friendly guidance and does not consume quota when IG Allow access to messages is disabled', async () => {
    await seedUserAndRule({ plan: 'free' });
    vi.spyOn(globalThis, 'fetch')
      // 1. Public reply succeeds
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: 'pub_1' }), { status: 200 }))
      // 2. Private DM fails with Meta #200 error
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: 200,
              message:
                '(#200) The account owner has disabled access to Instagram Direct Messaging Outside of Instagram App.',
            },
          }),
          { status: 400 },
        ),
      );

    await processCommentEvent(db, config, adapters, {
      igUserId: 'ig_999',
      commentId: 'c_disabled_dm',
      mediaId: 'media_1',
      commenterId: 'fan_9',
      commenterUsername: 'fan_nine',
      text: 'guide',
    });

    const usage = await db.select().from(schema.monthlyUsage);
    expect(usage[0]?.dmsSent ?? 0).toBe(0);

    const [log] = await db.select().from(schema.recentActivityLogs);
    expect(log?.status).toBe('failed');
    expect(log?.errorDetail).toContain('Allow access to messages');
  });
});
