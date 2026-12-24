import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createSqliteDb, schema } from '../db/index.js';
import type { AppConfig, QueueJob, RuntimeAdapters } from '../adapters/types.js';
import { createApp } from '../app.js';
import { encryptSecret } from '../lib/crypto.js';
import { signJwt } from '../lib/jwt.js';
import {
  matchesRuleText,
  processCommentEvent,
  processFollowGatePostback,
  processMessagingTextEvent,
  runDueAutomationReminders,
  syncRecentCommentsForAccount,
} from '../services/automation.js';
import { completeInstagramOAuth } from '../services/meta-oauth.js';
import { eq } from 'drizzle-orm';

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
    targetScope?: 'specific_media' | 'next_media' | 'all_media';
    includeStories?: boolean;
    mediaId?: string | null;
    createdAt?: number;
  }) {
    const now = opts.createdAt ?? Date.now();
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
    const triggerType = opts.triggerType ?? 'comment';
    const targetScope = opts.targetScope ?? 'specific_media';
    const defaultMediaId =
      triggerType === 'comment' && targetScope === 'specific_media'
        ? 'media_1'
        : null;
    await db.insert(schema.automationRules).values({
      id: 'rule_1',
      userId: 'user_1',
      igAccountId: 'acct_1',
      name: 'Send Guide',
      triggerType,
      targetScope,
      includeStories: opts.includeStories ? 1 : 0,
      mediaId: opts.mediaId !== undefined ? opts.mediaId : defaultMediaId,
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

  it('auto-binds Next post or Reel only to media published after rule creation', async () => {
    const ruleCreatedAt = Date.now();
    await seedUserAndRule({
      plan: 'free',
      triggerType: 'comment',
      targetScope: 'next_media',
      mediaId: null,
      createdAt: ruleCreatedAt,
    });

    const oldIso = new Date(ruleCreatedAt - 120_000).toISOString();
    const newIso = new Date(ruleCreatedAt + 15_000).toISOString();
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      // 1. Metadata lookup for old post -> ignored
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ id: 'old_post', media_type: 'VIDEO', timestamp: oldIso }),
          { status: 200 },
        ),
      )
      // 2. Metadata lookup for new Reel -> matches & claims
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: 'new_reel',
            media_type: 'VIDEO',
            timestamp: newIso,
            thumbnail_url: 'https://media.sprintdm.site/reel.jpg',
            caption: 'New reel guide',
          }),
          { status: 200 },
        ),
      )
      // 3. Public reply + 4. Private DM for c_new_1
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: 'pub_next_1' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ message_id: 'dm_next_1' }), { status: 200 }))
      // 5. Metadata lookup for second newer Reel -> ignored because rule already locked onto new_reel
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: 'pub_next_2' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ message_id: 'dm_next_2' }), { status: 200 }));

    // Comment on older post before rule -> ignored, stays unbound
    await processCommentEvent(db, config, adapters, {
      igUserId: 'ig_999',
      commentId: 'c_old_1',
      mediaId: 'old_post',
      commenterId: 'fan_1',
      text: 'guide',
    });

    let [ruleRow] = await db
      .select()
      .from(schema.automationRules)
      .where(eq(schema.automationRules.id, 'rule_1'));
    expect(ruleRow?.mediaId).toBeNull();

    // Comment on newly uploaded Reel -> binds rule to new_reel and sends DM
    await processCommentEvent(db, config, adapters, {
      igUserId: 'ig_999',
      commentId: 'c_new_1',
      mediaId: 'new_reel',
      commenterId: 'fan_2',
      text: 'guide please',
    });

    [ruleRow] = await db
      .select()
      .from(schema.automationRules)
      .where(eq(schema.automationRules.id, 'rule_1'));
    expect(ruleRow?.mediaId).toBe('new_reel');
    expect(ruleRow?.mediaCaptionPreview).toBe('New reel guide');

    // Subsequent comment on bound new_reel works directly without another media metadata fetch
    await processCommentEvent(db, config, adapters, {
      igUserId: 'ig_999',
      commentId: 'c_new_2',
      mediaId: 'new_reel',
      commenterId: 'fan_3',
      text: 'link',
    });

    // Comment on another post after binding -> must not fire because rule is locked to new_reel
    await processCommentEvent(db, config, adapters, {
      igUserId: 'ig_999',
      commentId: 'c_other_3',
      mediaId: 'second_reel',
      commenterId: 'fan_4',
      text: 'guide',
    });

    expect(fetchSpy).toHaveBeenCalledTimes(6);
  });

  it('fires Every post, Story & Reel rules across both feed comments and Story replies', async () => {
    await seedUserAndRule({
      plan: 'free',
      triggerType: 'comment',
      targetScope: 'all_media',
      includeStories: true,
      mediaId: null,
    });

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: 'pub_all_1' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ message_id: 'dm_all_1' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ message_id: 'story_all_1' }), { status: 200 }));

    // Any post/Reel comment matches
    await processCommentEvent(db, config, adapters, {
      igUserId: 'ig_999',
      commentId: 'c_any_reel',
      mediaId: 'random_reel_99',
      commenterId: 'fan_reel',
      text: 'guide',
    });

    // Any Story reaction or reply matches the same rule when includeStories=true
    await processMessagingTextEvent(db, config, adapters, {
      igUserId: 'ig_999',
      senderIgsid: 'igsid_story_every',
      mid: 'mid_story_every',
      text: 'link please',
      isStoryReply: true,
    });

    expect(fetchSpy).toHaveBeenCalledTimes(3);
    const logs = await db.select().from(schema.recentActivityLogs);
    expect(logs.map((l) => l.eventType).sort()).toEqual(['comment_dm', 'story_dm']);
  });

  it('validates & creates specific_media, next_media, and all_media rules via POST /api/rules on Free Starter', async () => {
    await seedUserAndRule({ plan: 'free' });
    const app = createApp(() => ({
      getDb: () => db,
      getConfig: () => config,
      getAdapters: () => adapters,
    }));
    const token = await signJwt('user_1', config.jwtSecret);
    const cookie = `sprintdm_session=${token}`;

    // specific_media without mediaId fails 400
    const badSpecific = await app.request('/api/rules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        igAccountId: 'acct_1',
        name: 'Missing target post',
        triggerType: 'comment',
        targetScope: 'specific_media',
        mediaId: null,
        matchType: 'contains',
        keywords: ['guide'],
        dmText: 'Here you go',
      }),
    });
    expect(badSpecific.status).toBe(400);

    // next_media succeeds on Free Starter with mediaId=null
    const nextRes = await app.request('/api/rules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        igAccountId: 'acct_1',
        name: 'Next Reel Drop',
        triggerType: 'comment',
        targetScope: 'next_media',
        mediaId: null,
        matchType: 'contains',
        keywords: ['reel'],
        dmText: 'Sent for my new reel!',
      }),
    });
    expect(nextRes.status).toBe(201);
    const nextJson = (await nextRes.json()) as {
      rule: { targetScope: string; includeStories: boolean; mediaId: string | null };
    };
    expect(nextJson.rule.targetScope).toBe('next_media');
    expect(nextJson.rule.includeStories).toBe(false);
    expect(nextJson.rule.mediaId).toBeNull();

    // all_media with includeStories=true succeeds on Free Starter
    const allRes = await app.request('/api/rules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        igAccountId: 'acct_1',
        name: 'Every Content',
        triggerType: 'comment',
        targetScope: 'all_media',
        includeStories: true,
        mediaId: null,
        matchType: 'contains',
        keywords: ['link'],
        dmText: 'Link from anywhere!',
      }),
    });
    expect(allRes.status).toBe(201);
    const allJson = (await allRes.json()) as {
      rule: { targetScope: string; includeStories: boolean; mediaId: string | null };
    };
    expect(allJson.rule.targetScope).toBe('all_media');
    expect(allJson.rule.includeStories).toBe(true);

    // specific_media succeeds with explicit nulls for disabled optional prompts/buttons
    const nullPromptsRes = await app.request('/api/rules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        igAccountId: 'acct_1',
        name: 'Test',
        templateId: null,
        triggerType: 'comment',
        targetScope: 'specific_media',
        includeStories: false,
        mediaId: '18012119886007922',
        scheduledPostId: null,
        matchType: 'contains',
        keywords: ['sound'],
        publicReplies: ['Check your Dm bro'],
        dmText: 'thanks for commenting bro',
        dmButtons: [],
        captureEmail: false,
        emailPrompt: null,
        requireFollowGate: false,
        followGatePrompt: null,
        notFollowingMessage: null,
        reminderEnabled: false,
        reminderDelayMinutes: 30,
        reminderText: null,
        isEnabled: true,
      }),
    });
    expect(nullPromptsRes.status).toBe(201);
    expect(allJson.rule.mediaId).toBeNull();
  });

  it('captures email leads via Freebie for Email, delivers freebie DM, and exports CSV safely', async () => {
    await seedUserAndRule({ plan: 'free' });
    await db
      .update(schema.automationRules)
      .set({
        templateId: 'email_freebie',
        captureEmail: 1,
        emailPrompt: 'Drop your best email below to unlock your freebie!',
      })
      .where(eq(schema.automationRules.id, 'rule_1'));

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      // 1. Public reply
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: 'pub_ec_1' }), { status: 200 }))
      // 2. Email prompt private reply (returns recipient_id!)
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ message_id: 'msg_ec_1', recipient_id: 'igsid_lead_1' }),
          { status: 200 },
        ),
      )
      // 3. Invalid text retry prompt
      .mockResolvedValueOnce(new Response(JSON.stringify({ message_id: 'msg_ec_retry' }), { status: 200 }))
      // 4. Final freebie link DM after valid email
      .mockResolvedValueOnce(new Response(JSON.stringify({ message_id: 'msg_ec_freebie' }), { status: 200 }));

    // Trigger comment
    await processCommentEvent(db, config, adapters, {
      igUserId: 'ig_999',
      commentId: 'c_email_1',
      mediaId: 'media_1',
      commenterId: 'fan_lead',
      commenterUsername: 'fan_lead',
      text: 'guide please',
    });

    // Fan sends non-email -> gentle retry
    await processMessagingTextEvent(db, config, adapters, {
      igUserId: 'ig_999',
      senderIgsid: 'igsid_lead_1',
      mid: 'mid_bad_email',
      text: 'hey send it!',
      isStoryReply: false,
    });

    // Fan sends real email -> saved as lead + unlocked freebie delivered
    await processMessagingTextEvent(db, config, adapters, {
      igUserId: 'ig_999',
      senderIgsid: 'igsid_lead_1',
      mid: 'mid_real_email',
      text: 'My email is Fan.Lead+1@Example.com thanks!',
      isStoryReply: false,
    });

    expect(fetchSpy).toHaveBeenCalledTimes(4);
    const finalPayload = JSON.parse(fetchSpy.mock.calls[3]![1]?.body as string);
    expect(finalPayload.recipient.id).toBe('igsid_lead_1');
    expect(finalPayload.message.attachment.payload.elements[0].title).toContain(
      'Here is your free guide!',
    );

    const app = createApp(() => ({
      getDb: () => db,
      getConfig: () => config,
      getAdapters: () => adapters,
    }));
    const token = await signJwt('user_1', config.jwtSecret);
    const cookie = `sprintdm_session=${token}`;

    const leadsRes = await app.request('/api/rules/leads?igAccountId=acct_1', {
      headers: { Cookie: cookie },
    });
    expect(leadsRes.status).toBe(200);
    const leadsPayload = (await leadsRes.json()) as {
      leads: Array<{ email: string; username: string | null; ruleName: string }>;
    };
    expect(leadsPayload.leads).toHaveLength(1);
    expect(leadsPayload.leads[0]?.email).toBe('fan.lead+1@example.com');
    expect(leadsPayload.leads[0]?.username).toBe('fan_lead');

    const csvRes = await app.request('/api/rules/leads/export?igAccountId=acct_1', {
      headers: { Cookie: cookie },
    });
    expect(csvRes.status).toBe(200);
    expect(await csvRes.text()).toContain('"fan.lead+1@example.com"');
  });

  it('tracks Link + Reminder clicks via /r/:id and sends follow-up DM only when unclicked', async () => {
    await seedUserAndRule({ plan: 'free' });
    await db
      .update(schema.automationRules)
      .set({
        templateId: 'link_reminder',
        reminderEnabled: 1,
        reminderDelayMinutes: 15,
        reminderText: 'Still want the guide? Tap below!',
      })
      .where(eq(schema.automationRules.id, 'rule_1'));

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      // Fan A comment: public reply + tracked DM
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: 'pub_rem_1' }), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message_id: 'dm_rem_1', recipient_id: 'igsid_a' }), {
          status: 200,
        }),
      )
      // Fan B comment: public reply + tracked DM
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: 'pub_rem_2' }), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message_id: 'dm_rem_2', recipient_id: 'igsid_b' }), {
          status: 200,
        }),
      )
      // Only Fan A receives reminder DM after delay
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message_id: 'dm_rem_followup' }), { status: 200 }),
      );

    await processCommentEvent(db, config, adapters, {
      igUserId: 'ig_999',
      commentId: 'c_rem_a',
      mediaId: 'media_1',
      commenterId: 'fan_a',
      commenterUsername: 'fan_a',
      text: 'guide',
    });

    await processCommentEvent(db, config, adapters, {
      igUserId: 'ig_999',
      commentId: 'c_rem_b',
      mediaId: 'media_1',
      commenterId: 'fan_b',
      commenterUsername: 'fan_b',
      text: 'link',
    });

    const deliveries = await db.select().from(schema.automationDeliveries);
    expect(deliveries).toHaveLength(2);
    const delA = deliveries.find((d) => d.recipientIgsid === 'igsid_a')!;
    const delB = deliveries.find((d) => d.recipientIgsid === 'igsid_b')!;

    // Verify tracked /r/:id URL was sent in initial DM
    const initialBody = JSON.parse(fetchSpy.mock.calls[1]![1]?.body as string);
    expect(initialBody.message.attachment.payload.elements[0].buttons[0].url).toBe(
      `http://localhost:8787/r/${delA.id}`,
    );

    // Fan B clicks the link -> redirects 302 and cancels reminder!
    const app = createApp(() => ({
      getDb: () => db,
      getConfig: () => config,
      getAdapters: () => adapters,
    }));
    const clickRes = await app.request(`/r/${delB.id}`);
    expect(clickRes.status).toBe(302);
    expect(clickRes.headers.get('location')).toBe('https://sprintdm.site/guide');

    // Fast-forward reminderDueAt for both deliveries to test cron
    await db
      .update(schema.automationDeliveries)
      .set({ reminderDueAt: Date.now() - 1000 });

    const cronRes = await runDueAutomationReminders(db, config, adapters);
    expect(cronRes.sent).toBe(1);
    expect(fetchSpy).toHaveBeenCalledTimes(5);

    const reminderCallBody = JSON.parse(fetchSpy.mock.calls[4]![1]?.body as string);
    expect(reminderCallBody.recipient.id).toBe('igsid_a');
    expect(reminderCallBody.message.attachment.payload.elements[0].title).toContain(
      'Still want the guide?',
    );
  });

  it('verifies webhooks signed with instagramAppSecret and logs invalid signatures', async () => {
    const enqueued: QueueJob[] = [];
    const customAdapters: RuntimeAdapters = {
      ...adapters,
      async enqueue(job) {
        enqueued.push(job);
      },
    };
    const app = createApp(() => ({
      getDb: () => db,
      getConfig: () => config,
      getAdapters: () => customAdapters,
    }));

    const body = JSON.stringify({
      object: 'instagram',
      entry: [
        {
          id: 'ig_999',
          changes: [
            {
              field: 'comments',
              value: {
                id: 'c_ig_secret_1',
                text: 'guide',
                from: { id: 'fan_ig_1', username: 'fan_ig' },
                media: { id: 'media_1' },
              },
            },
          ],
        },
      ],
    });

    const sign = async (secret: string) => {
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
      return (
        'sha256=' +
        Array.from(new Uint8Array(sig))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('')
      );
    };

    const badRes = await app.request('/webhooks/meta', {
      method: 'POST',
      headers: { 'x-hub-signature-256': 'sha256=deadbeef' },
      body,
    });
    expect(badRes.status).toBe(401);

    const igSig = await sign(config.instagramAppSecret);
    const okRes = await app.request('/webhooks/meta', {
      method: 'POST',
      headers: { 'x-hub-signature-256': igSig },
      body,
    });
    expect(okRes.status).toBe(200);
    expect(enqueued).toHaveLength(1);

    const whLogs = await db.select().from(schema.webhookEvents);
    expect(whLogs.some((w) => w.outcome === 'invalid_signature')).toBe(true);
    expect(whLogs.some((w) => w.outcome === 'enqueued')).toBe(true);
  });

  it('matches igAppScopedId, falls back to plain-text on 400 template rejection, and ignores empty keywords', async () => {
    expect(matchesRuleText('hello world', 'contains', [''])).toBe(false);
    await seedUserAndRule({ plan: 'free' });
    await db
      .update(schema.igAccounts)
      .set({ igAppScopedId: 'app_scoped_999' })
      .where(eq(schema.igAccounts.id, 'acct_1'));

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      // 1. Public reply
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: 'pub_fb_1' }), { status: 200 }))
      // 2. Private reply generic template rejected with 400
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ error: { code: 100, message: 'Template unsupported for comment_id' } }),
          { status: 400 },
        ),
      )
      // 3. Fallback plain-text private reply succeeds
      .mockResolvedValueOnce(new Response(JSON.stringify({ message_id: 'dm_txt_1' }), { status: 200 }));

    // Self-comment using igAppScopedId must be ignored
    await processCommentEvent(db, config, adapters, {
      igUserId: 'app_scoped_999',
      commentId: 'c_self_scoped',
      mediaId: 'media_1',
      commenterId: 'app_scoped_999',
      text: 'guide',
    });
    expect(fetchSpy).not.toHaveBeenCalled();

    // Real commenter arriving with entry.id = igAppScopedId matches and falls back cleanly
    await processCommentEvent(db, config, adapters, {
      igUserId: 'app_scoped_999',
      commentId: 'c_scoped_real',
      mediaId: 'media_1',
      commenterId: 'fan_real_1',
      commenterUsername: 'fan_real',
      text: 'guide please',
    });

    expect(fetchSpy).toHaveBeenCalledTimes(3);
    const fallbackBody = JSON.parse(fetchSpy.mock.calls[2]![1]?.body as string);
    expect(fallbackBody.recipient.comment_id).toBe('c_scoped_real');
    expect(fallbackBody.message.text).toContain('https://sprintdm.site/guide');
  });

  it('syncs missed comments on targeted media while skipping creator and processed comments', async () => {
    await seedUserAndRule({ plan: 'free' });
    await db.insert(schema.processedEvents).values({
      eventKey: 'meta:comment:c_already_done',
      createdAt: Date.now(),
    });

    const [acct] = await db.select().from(schema.igAccounts);
    const nowIso = new Date().toISOString();

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      // 1. GET /media_1/comments
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [
              { id: 'c_already_done', text: 'guide', timestamp: nowIso, from: { id: 'fan_old', username: 'fan_old' } },
              { id: 'c_creator', text: 'guide', timestamp: nowIso, from: { id: 'ig_999', username: 'creator_handle' } },
              { id: 'c_missed_1', text: 'send guide', timestamp: nowIso, from: { id: 'fan_new', username: 'fan_new' } },
            ],
          }),
          { status: 200 },
        ),
      )
      // 2. Public reply + 3. Private DM for c_missed_1
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: 'pub_sync_1' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ message_id: 'dm_sync_1' }), { status: 200 }));

    const syncRes = await syncRecentCommentsForAccount(db, config, adapters, acct!);
    expect(syncRes.mediaChecked).toBe(1);
    expect(syncRes.commentsFound).toBe(3);
    expect(syncRes.alreadyProcessed).toBe(1);
    expect(syncRes.dispatched).toBe(1);
    expect(syncRes.failed).toBe(0);
    expect(fetchSpy).toHaveBeenCalledTimes(3);
  });

  it('creates a dm_auto_reply rule via POST /api/rules and replies to incoming hello DM webhooks', async () => {
    const now = Date.now();
    await db.insert(schema.users).values({
      id: 'user_dm',
      name: 'DM Creator',
      plan: 'lifetime',
      createdAt: now,
      updatedAt: now,
    });
    const encryptedToken = await encryptSecret('ig_dm_token', config.tokenEncryptionKey);
    await db.insert(schema.igAccounts).values({
      id: 'acct_dm',
      userId: 'user_dm',
      igUserId: 'ig_dm_1',
      igAppScopedId: null,
      username: 'dm_creator',
      accountType: 'CREATOR',
      tokenMode: 'instagram',
      accessTokenEncrypted: encryptedToken,
      tokenExpiresAt: now + 86400_000,
      lastRefreshedAt: now,
      isActive: 1,
      createdAt: now,
    });

    const enqueued: QueueJob[] = [];
    const customAdapters: RuntimeAdapters = {
      ...adapters,
      async enqueue(job) {
        enqueued.push(job);
      },
    };
    const app = createApp(() => ({
      getDb: () => db,
      getConfig: () => config,
      getAdapters: () => customAdapters,
    }));
    const token = await signJwt('user_dm', config.jwtSecret);
    const cookie = `sprintdm_session=${token}`;

    const createRes = await app.request('/api/rules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        igAccountId: 'acct_dm',
        name: 'DM Keyword Auto-Reply',
        templateId: 'dm_auto_reply',
        triggerType: 'dm_keyword',
        targetScope: 'specific_media',
        includeStories: false,
        mediaId: null,
        scheduledPostId: null,
        matchType: 'contains',
        keywords: ['hello', 'hi'],
        publicReplies: [],
        dmText: 'Hey! Thanks for messaging me — here is what you requested.',
        dmButtons: [],
        captureEmail: false,
        emailPrompt: null,
        requireFollowGate: false,
        followGatePrompt: null,
        notFollowingMessage: null,
        reminderEnabled: false,
        reminderDelayMinutes: 30,
        reminderText: null,
        isEnabled: true,
      }),
    });
    expect(createRes.status).toBe(201);

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify({ message_id: 'dm_reply_1' }), { status: 200 }));

    const webhookBody = JSON.stringify({
      object: 'instagram',
      entry: [
        {
          id: 'ig_dm_1',
          messaging: [
            {
              sender: { id: 'fan_dm_123' },
              recipient: { id: 'ig_dm_1' },
              message: { mid: 'mid_hello_1', text: 'hello' },
            },
          ],
        },
      ],
    });
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(config.instagramAppSecret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign'],
    );
    const rawSig = await crypto.subtle.sign(
      'HMAC',
      key,
      new TextEncoder().encode(webhookBody),
    );
    const sig =
      'sha256=' +
      Array.from(new Uint8Array(rawSig))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');

    const webhookRes = await app.request('/webhooks/meta', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Hub-Signature-256': sig,
      },
      body: webhookBody,
    });
    expect(webhookRes.status).toBe(200);
    expect(enqueued).toHaveLength(1);
    expect(enqueued[0]?.type).toBe('PROCESS_DM_KEYWORD');

    await processMessagingTextEvent(
      db,
      config,
      customAdapters,
      enqueued[0]!.payload as unknown as Parameters<typeof processMessagingTextEvent>[3],
    );

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const sentBody = JSON.parse(fetchSpy.mock.calls[0]![1]?.body as string);
    expect(sentBody.recipient.id).toBe('fan_dm_123');
    expect(sentBody.message.text).toBe(
      'Hey! Thanks for messaging me — here is what you requested.',
    );
  });
});
