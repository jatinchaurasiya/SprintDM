import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { createSqliteDb, schema } from '../db/index.js';
import type { AppConfig, QueueJob, RuntimeAdapters } from '../adapters/types.js';
import { createApp } from '../app.js';
import { encryptSecret } from '../lib/crypto.js';
import { signJwt } from '../lib/jwt.js';
import { processCommentEvent } from '../services/automation.js';
import { runDueScheduledPosts } from '../services/scheduler.js';
import { runDailyMaintenanceCron } from '../services/meta-oauth.js';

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

describe('scheduled Reel automations, rule editing & scheduler editing', () => {
  let db: ReturnType<typeof setupInMemoryDb>;
  let config: AppConfig;
  let adapters: RuntimeAdapters;

  beforeEach(() => {
    db = setupInMemoryDb();
    config = createTestConfig();
    adapters = createTestAdapters();
    vi.restoreAllMocks();
  });

  async function seedWorkspace(plan: 'free' | 'lifetime' = 'free') {
    const now = Date.now();
    await db.insert(schema.users).values([
      {
        id: 'user_1',
        email: 'creator@sprintdm.site',
        name: 'Creator One',
        plan,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'user_2',
        email: 'other@sprintdm.site',
        name: 'Creator Two',
        plan: 'free',
        createdAt: now,
        updatedAt: now,
      },
    ]);
    const encToken = await encryptSecret('ig_access_token_xyz', TEST_KEY);
    await db.insert(schema.igAccounts).values([
      {
        id: 'acct_1',
        userId: 'user_1',
        igUserId: 'ig_999',
        username: 'creator_one',
        accountType: 'CREATOR',
        accessTokenEncrypted: encToken,
        tokenExpiresAt: now + 86_400_000,
        lastRefreshedAt: now,
        isActive: 1,
        createdAt: now,
      },
      {
        id: 'acct_2',
        userId: 'user_2',
        igUserId: 'ig_888',
        username: 'creator_two',
        accountType: 'CREATOR',
        accessTokenEncrypted: encToken,
        tokenExpiresAt: now + 86_400_000,
        lastRefreshedAt: now,
        isActive: 1,
        createdAt: now,
      },
    ]);

    const app = createApp(() => ({
      getDb: () => db,
      getConfig: () => config,
      getAdapters: () => adapters,
    }));
    const token1 = await signJwt('user_1', config.jwtSecret);
    const token2 = await signJwt('user_2', config.jwtSecret);
    return {
      app,
      cookie1: `sprintdm_session=${token1}`,
      cookie2: `sprintdm_session=${token2}`,
      now,
    };
  }

  it('links multiple rules to a scheduled Reel, binds all of them on publish, and triggers webhook DMs', async () => {
    const { app, cookie1, now } = await seedWorkspace('free');

    await db.insert(schema.scheduledPosts).values({
      id: 'sp_reel_1',
      userId: 'user_1',
      igAccountId: 'acct_1',
      mediaType: 'REELS',
      r2KeysJson: JSON.stringify(['uploads/user_1/reel-1.mp4']),
      caption: 'Comment GUIDE for my template!',
      scheduledAt: now + 3_600_000,
      status: 'scheduled',
      createdAt: now,
      updatedAt: now,
    });

    // Create Rule A attached to the scheduled Reel
    const resA = await app.request('/api/rules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
      body: JSON.stringify({
        igAccountId: 'acct_1',
        name: 'Reel Guide DM',
        triggerType: 'comment',
        targetScope: 'specific_media',
        scheduledPostId: 'sp_reel_1',
        mediaId: null,
        matchType: 'contains',
        keywords: ['guide'],
        publicReplies: ['Sent!'],
        dmText: 'Here is your guide!',
      }),
    });
    expect(resA.status).toBe(201);
    const ruleA = (await resA.json()) as {
      rule: {
        id: string;
        mediaId: string | null;
        scheduledPostId: string | null;
        scheduledPost: { id: string; status: string; mediaUrls: string[] } | null;
      };
    };
    expect(ruleA.rule.scheduledPostId).toBe('sp_reel_1');
    expect(ruleA.rule.mediaId).toBeNull();
    expect(ruleA.rule.scheduledPost?.status).toBe('scheduled');
    expect(ruleA.rule.scheduledPost?.mediaUrls).toEqual([
      'https://media.sprintdm.site/uploads/user_1/reel-1.mp4',
    ]);

    // Create Rule B attached to the SAME scheduled Reel
    const resB = await app.request('/api/rules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
      body: JSON.stringify({
        igAccountId: 'acct_1',
        name: 'Reel Price DM',
        triggerType: 'comment',
        targetScope: 'specific_media',
        scheduledPostId: 'sp_reel_1',
        mediaId: null,
        matchType: 'contains',
        keywords: ['price'],
        dmText: 'Pricing is $29 one-time!',
      }),
    });
    expect(resB.status).toBe(201);
    const ruleB = (await resB.json()) as { rule: { id: string } };

    // Scheduler GET surfaces BOTH linked rules and keeps autoAttachRuleId on Rule A
    const schedList = await app.request('/api/scheduler?igAccountId=acct_1', {
      headers: { Cookie: cookie1 },
    });
    const schedBody = (await schedList.json()) as {
      posts: Array<{
        id: string;
        autoAttachRuleId: string | null;
        hasMedia: boolean;
        linkedRules: Array<{ id: string; name: string; isEnabled: boolean }>;
      }>;
    };
    expect(schedBody.posts[0]?.autoAttachRuleId).toBe(ruleA.rule.id);
    expect(schedBody.posts[0]?.hasMedia).toBe(true);
    expect(schedBody.posts[0]?.linkedRules.map((r) => r.id).sort()).toEqual(
      [ruleA.rule.id, ruleB.rule.id].sort(),
    );

    // Unpublished rule must NOT match comments on unrelated live media
    const noopFetch = vi.spyOn(globalThis, 'fetch');
    await processCommentEvent(db, config, adapters, {
      igUserId: 'ig_999',
      commentId: 'c_unrelated',
      mediaId: 'old_live_media',
      commenterId: 'fan_1',
      commenterUsername: 'fan_1',
      text: 'guide please',
    });
    expect(noopFetch).not.toHaveBeenCalled();

    // Move scheduledAt to due & publish Reel
    await db
      .update(schema.scheduledPosts)
      .set({ scheduledAt: now - 1000, metaCreationId: 'container_ready_1' })
      .where(eq(schema.scheduledPosts.id, 'sp_reel_1'));

    noopFetch
      // getContainerStatus -> FINISHED
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status_code: 'FINISHED' }), { status: 200 }),
      )
      // publishMediaContainer -> ig_pub_reel_99
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: 'ig_pub_reel_99' }), { status: 200 }),
      );

    const run = await runDueScheduledPosts(db, config, adapters);
    expect(run.published).toBe(1);

    const [updatedA] = await db
      .select()
      .from(schema.automationRules)
      .where(eq(schema.automationRules.id, ruleA.rule.id));
    const [updatedB] = await db
      .select()
      .from(schema.automationRules)
      .where(eq(schema.automationRules.id, ruleB.rule.id));
    expect(updatedA?.mediaId).toBe('ig_pub_reel_99');
    expect(updatedB?.mediaId).toBe('ig_pub_reel_99');
    expect(updatedA?.scheduledPostId).toBe('sp_reel_1');

    // Now comments on the newly published Reel trigger Rule B immediately
    noopFetch
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message_id: 'dm_b_1' }), { status: 200 }),
      );
    await processCommentEvent(db, config, adapters, {
      igUserId: 'ig_999',
      commentId: 'c_price_1',
      mediaId: 'ig_pub_reel_99',
      commenterId: 'fan_2',
      commenterUsername: 'fan_2',
      text: 'price?',
    });
    expect(noopFetch).toHaveBeenCalledTimes(3);
  });

  it('guards ownership, failed posts, already-published race, and legacy autoAttachRuleId safety', async () => {
    const { app, cookie1, now } = await seedWorkspace('free');

    await db.insert(schema.scheduledPosts).values([
      {
        id: 'sp_other',
        userId: 'user_2',
        igAccountId: 'acct_2',
        mediaType: 'REELS',
        r2KeysJson: JSON.stringify(['uploads/user_2/other.mp4']),
        caption: 'other user reel',
        scheduledAt: now + 3_600_000,
        status: 'scheduled',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'sp_failed',
        userId: 'user_1',
        igAccountId: 'acct_1',
        mediaType: 'REELS',
        r2KeysJson: JSON.stringify(['uploads/user_1/fail.mp4']),
        caption: 'failed reel',
        scheduledAt: now - 3_600_000,
        status: 'failed',
        errorMessage: 'Transient error',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'sp_already_pub',
        userId: 'user_1',
        igAccountId: 'acct_1',
        mediaType: 'REELS',
        r2KeysJson: JSON.stringify(['uploads/user_1/done.mp4']),
        caption: 'already live',
        scheduledAt: now - 60_000,
        status: 'published',
        igMediaId: 'ig_live_77',
        createdAt: now,
        updatedAt: now,
      },
    ]);

    const foreignRes = await app.request('/api/rules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
      body: JSON.stringify({
        igAccountId: 'acct_1',
        name: 'Foreign target',
        triggerType: 'comment',
        targetScope: 'specific_media',
        scheduledPostId: 'sp_other',
        matchType: 'any',
        dmText: 'nope',
      }),
    });
    expect(foreignRes.status).toBe(404);

    const failedRes = await app.request('/api/rules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
      body: JSON.stringify({
        igAccountId: 'acct_1',
        name: 'Failed target',
        triggerType: 'comment',
        targetScope: 'specific_media',
        scheduledPostId: 'sp_failed',
        matchType: 'any',
        dmText: 'nope',
      }),
    });
    expect(failedRes.status).toBe(400);

    // Selecting a post that just finished publishing binds igMediaId immediately
    const raceRes = await app.request('/api/rules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
      body: JSON.stringify({
        igAccountId: 'acct_1',
        name: 'Just published',
        triggerType: 'comment',
        targetScope: 'specific_media',
        scheduledPostId: 'sp_already_pub',
        matchType: 'any',
        dmText: 'Live right away!',
      }),
    });
    expect(raceRes.status).toBe(201);
    const raceBody = (await raceRes.json()) as {
      rule: { mediaId: string | null; scheduledPostId: string | null };
    };
    expect(raceBody.rule.mediaId).toBe('ig_live_77');
    expect(raceBody.rule.scheduledPostId).toBe('sp_already_pub');

    // Legacy autoAttachRuleId must NOT overwrite a rule that moved to another post
    await db.insert(schema.scheduledPosts).values([
      {
        id: 'sp_old_legacy',
        userId: 'user_1',
        igAccountId: 'acct_1',
        mediaType: 'IMAGE',
        r2KeysJson: JSON.stringify(['uploads/user_1/old.jpg']),
        caption: 'old legacy',
        scheduledAt: now - 1000,
        status: 'scheduled',
        metaCreationId: 'c_old',
        autoAttachRuleId: 'rule_moved',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'sp_new_target',
        userId: 'user_1',
        igAccountId: 'acct_1',
        mediaType: 'REELS',
        r2KeysJson: JSON.stringify(['uploads/user_1/new.mp4']),
        caption: 'new target',
        scheduledAt: now + 3_600_000,
        status: 'scheduled',
        createdAt: now,
        updatedAt: now,
      },
    ]);
    await db.insert(schema.automationRules).values({
      id: 'rule_moved',
      userId: 'user_1',
      igAccountId: 'acct_1',
      name: 'Moved rule',
      triggerType: 'comment',
      targetScope: 'specific_media',
      scheduledPostId: 'sp_new_target',
      mediaId: null,
      matchType: 'any',
      dmText: 'Stay on new target!',
      isEnabled: 1,
      createdAt: now,
      updatedAt: now,
    });
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status_code: 'FINISHED' }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: 'ig_old_pub' }), { status: 200 }),
      );
    await runDueScheduledPosts(db, config, adapters);
    const [movedRule] = await db
      .select()
      .from(schema.automationRules)
      .where(eq(schema.automationRules.id, 'rule_moved'));
    expect(movedRule?.scheduledPostId).toBe('sp_new_target');
    expect(movedRule?.mediaId).toBeNull();
  });

  it('edits automation rules cleanly, enforces merged-state validation, preserves paused state, and syncs post pointers', async () => {
    const { app, cookie1, now } = await seedWorkspace('free');

    await db.insert(schema.scheduledPosts).values([
      {
        id: 'sp_1',
        userId: 'user_1',
        igAccountId: 'acct_1',
        mediaType: 'REELS',
        r2KeysJson: JSON.stringify(['uploads/user_1/a.mp4']),
        caption: 'Reel A',
        scheduledAt: now + 3_600_000,
        status: 'scheduled',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'sp_2',
        userId: 'user_1',
        igAccountId: 'acct_1',
        mediaType: 'REELS',
        r2KeysJson: JSON.stringify(['uploads/user_1/b.mp4']),
        caption: 'Reel B',
        scheduledAt: now + 7_200_000,
        status: 'scheduled',
        createdAt: now,
        updatedAt: now,
      },
    ]);

    const createRes = await app.request('/api/rules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
      body: JSON.stringify({
        igAccountId: 'acct_1',
        name: 'Rule One',
        triggerType: 'comment',
        targetScope: 'specific_media',
        scheduledPostId: 'sp_1',
        matchType: 'contains',
        keywords: ['guide'],
        dmText: 'First DM',
        isEnabled: false,
      }),
    });
    const { rule: r1 } = (await createRes.json()) as {
      rule: { id: string; createdAt: number };
    };

    const createRes2 = await app.request('/api/rules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
      body: JSON.stringify({
        igAccountId: 'acct_1',
        name: 'Rule Two',
        triggerType: 'comment',
        targetScope: 'specific_media',
        scheduledPostId: 'sp_1',
        matchType: 'contains',
        keywords: ['link'],
        dmText: 'Second DM',
      }),
    });
    const { rule: r2 } = (await createRes2.json()) as { rule: { id: string } };

    // Merged-state validation rejects email capture without prompt, reminder without buttons, exact match without keywords
    expect(
      (
        await app.request(`/api/rules/${r1.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
          body: JSON.stringify({ captureEmail: true, emailPrompt: '' }),
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await app.request(`/api/rules/${r1.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
          body: JSON.stringify({ reminderEnabled: true, dmButtons: [] }),
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await app.request(`/api/rules/${r1.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
          body: JSON.stringify({ matchType: 'exact', keywords: [] }),
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await app.request(`/api/rules/${r1.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
          body: JSON.stringify({ requireFollowGate: true }),
        })
      ).status,
    ).toBe(403);

    // Move Rule One to sp_2 while editing copy: preserves paused state + createdAt, promotes Rule Two on sp_1
    const patchRes = await app.request(`/api/rules/${r1.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
      body: JSON.stringify({
        name: 'Rule One Edited',
        scheduledPostId: 'sp_2',
        keywords: ['vip'],
        dmText: 'Updated DM text',
      }),
    });
    expect(patchRes.status).toBe(200);
    const patched = (await patchRes.json()) as {
      rule: {
        name: string;
        isEnabled: boolean;
        createdAt: number;
        scheduledPostId: string | null;
        mediaCaptionPreview: string | null;
      };
    };
    expect(patched.rule.name).toBe('Rule One Edited');
    expect(patched.rule.isEnabled).toBe(false);
    expect(patched.rule.createdAt).toBe(r1.createdAt);
    expect(patched.rule.scheduledPostId).toBe('sp_2');
    expect(patched.rule.mediaCaptionPreview).toBe('Reel B');

    const [post1] = await db
      .select()
      .from(schema.scheduledPosts)
      .where(eq(schema.scheduledPosts.id, 'sp_1'));
    expect(post1?.autoAttachRuleId).toBe(r2.id);

    // Switching triggerType to dm_keyword clears stale target pointers cleanly
    const dmSwitch = await app.request(`/api/rules/${r1.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
      body: JSON.stringify({ triggerType: 'dm_keyword' }),
    });
    expect(dmSwitch.status).toBe(200);
    const dmRule = (await dmSwitch.json()) as {
      rule: {
        triggerType: string;
        mediaId: string | null;
        scheduledPostId: string | null;
        mediaCaptionPreview: string | null;
      };
    };
    expect(dmRule.rule.triggerType).toBe('dm_keyword');
    expect(dmRule.rule.mediaId).toBeNull();
    expect(dmRule.rule.scheduledPostId).toBeNull();
    expect(dmRule.rule.mediaCaptionPreview).toBeNull();

    const [post2] = await db
      .select()
      .from(schema.scheduledPosts)
      .where(eq(schema.scheduledPosts.id, 'sp_2'));
    expect(post2?.autoAttachRuleId).toBeNull();

    // Deleting Rule Two clears sp_1's autoAttachRuleId
    const delRes = await app.request(`/api/rules/${r2.id}`, {
      method: 'DELETE',
      headers: { Cookie: cookie1 },
    });
    expect(delRes.status).toBe(200);
    const [post1AfterDel] = await db
      .select()
      .from(schema.scheduledPosts)
      .where(eq(schema.scheduledPosts.id, 'sp_1'));
    expect(post1AfterDel?.autoAttachRuleId).toBeNull();
  });

  it('edits scheduled posts atomically, resets metaCreationId, propagates caption, retries failed posts without extra quota, and detaches rules on delete', async () => {
    const { app, cookie1, now } = await seedWorkspace('free');
    const monthKey = new Date().toISOString().slice(0, 7);

    // Seed quota at 1 post used
    await db.insert(schema.monthlyUsage).values({
      userId: 'user_1',
      monthKey,
      dmsSent: 0,
      postsScheduled: 1,
    });

    await db.insert(schema.scheduledPosts).values([
      {
        id: 'sp_edit',
        userId: 'user_1',
        igAccountId: 'acct_1',
        mediaType: 'REELS',
        r2KeysJson: JSON.stringify(['uploads/user_1/edit.mp4']),
        caption: 'Original caption',
        scheduledAt: now + 3_600_000,
        status: 'scheduled',
        metaCreationId: 'stale_meta_container',
        autoAttachRuleId: 'r_edit',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'sp_publishing',
        userId: 'user_1',
        igAccountId: 'acct_1',
        mediaType: 'IMAGE',
        r2KeysJson: JSON.stringify(['uploads/user_1/pubing.jpg']),
        caption: 'Publishing now',
        scheduledAt: now - 1000,
        status: 'publishing',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'sp_published',
        userId: 'user_1',
        igAccountId: 'acct_1',
        mediaType: 'IMAGE',
        r2KeysJson: JSON.stringify([]),
        caption: 'Live now',
        scheduledAt: now - 3_600_000,
        status: 'published',
        igMediaId: 'ig_done_1',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'sp_retry',
        userId: 'user_1',
        igAccountId: 'acct_1',
        mediaType: 'REELS',
        r2KeysJson: JSON.stringify(['uploads/user_1/retry.mp4']),
        caption: 'Failed once',
        scheduledAt: now - 3_600_000,
        status: 'failed',
        errorMessage: 'Meta 500',
        retryCount: 3,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    await db.insert(schema.automationRules).values([
      {
        id: 'r_edit',
        userId: 'user_1',
        igAccountId: 'acct_1',
        name: 'Primary rule',
        triggerType: 'comment',
        targetScope: 'specific_media',
        scheduledPostId: 'sp_edit',
        mediaId: null,
        mediaCaptionPreview: 'Original caption',
        matchType: 'any',
        dmText: 'Hey!',
        isEnabled: 1,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'r_sibling',
        userId: 'user_1',
        igAccountId: 'acct_1',
        name: 'Sibling rule',
        triggerType: 'comment',
        targetScope: 'specific_media',
        scheduledPostId: 'sp_edit',
        mediaId: null,
        mediaCaptionPreview: 'Original caption',
        matchType: 'contains',
        keywordsJson: JSON.stringify(['bonus']),
        dmText: 'Bonus!',
        isEnabled: 1,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'r_live_history',
        userId: 'user_1',
        igAccountId: 'acct_1',
        name: 'Live history rule',
        triggerType: 'comment',
        targetScope: 'specific_media',
        scheduledPostId: 'sp_published',
        mediaId: 'ig_done_1',
        matchType: 'any',
        dmText: 'Still active!',
        isEnabled: 1,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    // Reject publishing / published edits with 409
    expect(
      (
        await app.request('/api/scheduler/sp_publishing', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
          body: JSON.stringify({ caption: 'Nope' }),
        })
      ).status,
    ).toBe(409);
    expect(
      (
        await app.request('/api/scheduler/sp_published', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
          body: JSON.stringify({ caption: 'Nope' }),
        })
      ).status,
    ).toBe(409);

    // Reject mismatched file extension and path traversal
    expect(
      (
        await app.request('/api/scheduler/sp_edit', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
          body: JSON.stringify({ mediaType: 'IMAGE' }),
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await app.request('/api/scheduler/sp_edit', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
          body: JSON.stringify({ r2Keys: ['uploads/user_1/../user_2/evil.mp4'] }),
        })
      ).status,
    ).toBe(400);

    // Valid edit: updates caption, propagates to ALL waiting linked rules, resets metaCreationId, keeps sibling rule intact
    const newTime = now + 7_200_000;
    const editRes = await app.request('/api/scheduler/sp_edit', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
      body: JSON.stringify({
        caption: 'Updated Reel caption!',
        scheduledAt: newTime,
      }),
    });
    expect(editRes.status).toBe(200);
    const [editedRow] = await db
      .select()
      .from(schema.scheduledPosts)
      .where(eq(schema.scheduledPosts.id, 'sp_edit'));
    expect(editedRow?.caption).toBe('Updated Reel caption!');
    expect(editedRow?.metaCreationId).toBeNull();
    const [rEditAfter] = await db
      .select()
      .from(schema.automationRules)
      .where(eq(schema.automationRules.id, 'r_edit'));
    const [rSiblingAfter] = await db
      .select()
      .from(schema.automationRules)
      .where(eq(schema.automationRules.id, 'r_sibling'));
    expect(rEditAfter?.mediaCaptionPreview).toBe('Updated Reel caption!');
    expect(rSiblingAfter?.mediaCaptionPreview).toBe('Updated Reel caption!');
    expect(rSiblingAfter?.scheduledPostId).toBe('sp_edit');

    // Clearing autoAttachRuleId pauses primary rule without touching sibling rule
    const clearAutoRes = await app.request('/api/scheduler/sp_edit', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
      body: JSON.stringify({ autoAttachRuleId: null }),
    });
    expect(clearAutoRes.status).toBe(200);
    const [rEditCleared] = await db
      .select()
      .from(schema.automationRules)
      .where(eq(schema.automationRules.id, 'r_edit'));
    const [rSiblingKept] = await db
      .select()
      .from(schema.automationRules)
      .where(eq(schema.automationRules.id, 'r_sibling'));
    expect(rEditCleared?.scheduledPostId).toBeNull();
    expect(rEditCleared?.isEnabled).toBe(0);
    expect(rSiblingKept?.scheduledPostId).toBe('sp_edit');
    expect(rSiblingKept?.isEnabled).toBe(1);

    // Reschedule failed post -> resets status, retryCount, errorMessage without charging extra quota
    const retryRes = await app.request('/api/scheduler/sp_retry', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
      body: JSON.stringify({
        caption: 'Retrying Reel!',
        scheduledAt: now + 5_400_000,
      }),
    });
    expect(retryRes.status).toBe(200);
    const [retriedRow] = await db
      .select()
      .from(schema.scheduledPosts)
      .where(eq(schema.scheduledPosts.id, 'sp_retry'));
    expect(retriedRow?.status).toBe('scheduled');
    expect(retriedRow?.retryCount).toBe(0);
    expect(retriedRow?.errorMessage).toBeNull();
    const [usage] = await db
      .select()
      .from(schema.monthlyUsage)
      .where(eq(schema.monthlyUsage.userId, 'user_1'));
    expect(usage?.postsScheduled).toBe(1);

    // Deleting unpublished sp_edit detaches & pauses remaining waiting sibling rule
    const delEditRes = await app.request('/api/scheduler/sp_edit', {
      method: 'DELETE',
      headers: { Cookie: cookie1 },
    });
    expect(delEditRes.status).toBe(200);
    const delEditBody = (await delEditRes.json()) as {
      ok: boolean;
      detachedRulesCount: number;
    };
    expect(delEditBody.detachedRulesCount).toBe(1);
    const [rSiblingDetached] = await db
      .select()
      .from(schema.automationRules)
      .where(eq(schema.automationRules.id, 'r_sibling'));
    expect(rSiblingDetached?.scheduledPostId).toBeNull();
    expect(rSiblingDetached?.isEnabled).toBe(0);

    // Deleting published history row keeps live rule active and only clears scheduledPostId
    const delPubRes = await app.request('/api/scheduler/sp_published', {
      method: 'DELETE',
      headers: { Cookie: cookie1 },
    });
    expect(delPubRes.status).toBe(200);
    const [rLiveAfter] = await db
      .select()
      .from(schema.automationRules)
      .where(eq(schema.automationRules.id, 'r_live_history'));
    expect(rLiveAfter?.scheduledPostId).toBeNull();
    expect(rLiveAfter?.mediaId).toBe('ig_done_1');
    expect(rLiveAfter?.isEnabled).toBe(1);
  });

  it('retains R2 keys on terminal failure for retry and prunes failed post media after 30 days', async () => {
    await seedWorkspace('free');
    const now = Date.now();
    await db.insert(schema.scheduledPosts).values([
      {
        id: 'sp_term_fail',
        userId: 'user_1',
        igAccountId: 'acct_1',
        mediaType: 'REELS',
        r2KeysJson: JSON.stringify(['uploads/user_1/keep-me.mp4']),
        caption: 'Will fail',
        scheduledAt: now - 1000,
        status: 'scheduled',
        retryCount: 2,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'sp_aged_fail',
        userId: 'user_1',
        igAccountId: 'acct_1',
        mediaType: 'REELS',
        r2KeysJson: JSON.stringify(['uploads/user_1/aged.mp4']),
        caption: 'Old failed',
        scheduledAt: now - 40 * 86_400_000,
        status: 'failed',
        retryCount: 3,
        createdAt: now - 40 * 86_400_000,
        updatedAt: now - 35 * 86_400_000,
      },
    ]);

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { message: 'Temporary Meta error' } }), {
        status: 500,
      }),
    );

    const run = await runDueScheduledPosts(db, config, adapters);
    expect(run.failed).toBe(1);

    const [freshFail] = await db
      .select()
      .from(schema.scheduledPosts)
      .where(eq(schema.scheduledPosts.id, 'sp_term_fail'));
    expect(freshFail?.status).toBe('failed');
    expect(JSON.parse(freshFail!.r2KeysJson)).toEqual(['uploads/user_1/keep-me.mp4']);

    await runDailyMaintenanceCron(db, config);
    const [agedAfter] = await db
      .select()
      .from(schema.scheduledPosts)
      .where(eq(schema.scheduledPosts.id, 'sp_aged_fail'));
    expect(JSON.parse(agedAfter!.r2KeysJson)).toEqual([]);

    const [freshAfterCron] = await db
      .select()
      .from(schema.scheduledPosts)
      .where(eq(schema.scheduledPosts.id, 'sp_term_fail'));
    expect(JSON.parse(freshAfterCron!.r2KeysJson)).toEqual([
      'uploads/user_1/keep-me.mp4',
    ]);
  });

  it('advances IMAGE containers non-blockingly across cron ticks and retries transient 9007 without dropping metaCreationId', async () => {
    const { now } = await seedWorkspace('lifetime');
    await db.insert(schema.scheduledPosts).values({
      id: 'sp_img_9007',
      userId: 'user_1',
      igAccountId: 'acct_1',
      mediaType: 'IMAGE',
      r2KeysJson: JSON.stringify(['uploads/user_1/photo.jpg']),
      caption: 'Fresh image',
      scheduledAt: now - 1000,
      status: 'scheduled',
      createdAt: now,
      updatedAt: now,
    });

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      // Tick 1: create container -> IN_PROGRESS (returns immediately, no sleep)
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: 'c_img_1' }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status_code: 'IN_PROGRESS' }), { status: 200 }),
      )
      // Tick 2: status FINISHED -> media_publish transiently returns 9007
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status_code: 'FINISHED' }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              message: 'Media ID is not available',
              code: 9007,
              error_subcode: 2207027,
            },
          }),
          { status: 400 },
        ),
      )
      // Tick 3: status FINISHED -> media_publish succeeds on the SAME creationId
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status_code: 'FINISHED' }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: 'ig_img_pub_1' }), { status: 200 }),
      );

    // Tick 1
    const run1 = await runDueScheduledPosts(db, config, adapters);
    expect(run1.published).toBe(0);
    expect(run1.failed).toBe(0);
    let [post] = await db
      .select()
      .from(schema.scheduledPosts)
      .where(eq(schema.scheduledPosts.id, 'sp_img_9007'));
    expect(post?.status).toBe('scheduled');
    expect(post?.metaCreationId).toBe('c_img_1');
    expect(post?.containerCreatedAt).not.toBeNull();
    expect(post?.retryCount).toBe(0);

    // Advance scheduledAt to simulate next cron tick (Tick 2)
    await db
      .update(schema.scheduledPosts)
      .set({ scheduledAt: Date.now() - 1000 })
      .where(eq(schema.scheduledPosts.id, 'sp_img_9007'));
    const run2 = await runDueScheduledPosts(db, config, adapters);
    expect(run2.published).toBe(0);
    expect(run2.failed).toBe(0);
    [post] = await db
      .select()
      .from(schema.scheduledPosts)
      .where(eq(schema.scheduledPosts.id, 'sp_img_9007'));
    expect(post?.status).toBe('scheduled');
    expect(post?.metaCreationId).toBe('c_img_1');
    expect(post?.retryCount).toBe(0);

    // Advance scheduledAt to simulate next cron tick (Tick 3)
    await db
      .update(schema.scheduledPosts)
      .set({ scheduledAt: Date.now() - 1000 })
      .where(eq(schema.scheduledPosts.id, 'sp_img_9007'));
    const run3 = await runDueScheduledPosts(db, config, adapters);
    expect(run3.published).toBe(1);
    expect(run3.failed).toBe(0);
    expect(fetchSpy).toHaveBeenCalledTimes(6);

    [post] = await db
      .select()
      .from(schema.scheduledPosts)
      .where(eq(schema.scheduledPosts.id, 'sp_img_9007'));
    expect(post?.status).toBe('published');
    expect(post?.igMediaId).toBe('ig_img_pub_1');
    expect(post?.metaCreationId).toBe('c_img_1');
    expect(post?.containerCreatedAt).toBeNull();
    expect(post?.errorMessage).toBeNull();
  });

  it('preserves metaCreationId within deadline and fails cleanly after 45-minute container wait', async () => {
    const { now } = await seedWorkspace('lifetime');
    await db.insert(schema.scheduledPosts).values([
      {
        id: 'sp_img_pending',
        userId: 'user_1',
        igAccountId: 'acct_1',
        mediaType: 'IMAGE',
        r2KeysJson: JSON.stringify(['uploads/user_1/slow.jpg']),
        caption: 'Slow image',
        scheduledAt: now - 1000,
        status: 'scheduled',
        metaCreationId: 'c_img_slow',
        containerCreatedAt: now - 5 * 60_000,
        retryCount: 0,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'sp_img_stuck_forever',
        userId: 'user_1',
        igAccountId: 'acct_1',
        mediaType: 'IMAGE',
        r2KeysJson: JSON.stringify(['uploads/user_1/stuck.jpg']),
        caption: 'Stuck image',
        scheduledAt: now - 1000,
        status: 'scheduled',
        metaCreationId: 'c_img_stuck',
        containerCreatedAt: now - 50 * 60_000,
        retryCount: 0,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const u = String(url);
      if (u.includes('fields=status_code')) {
        return new Response(JSON.stringify({ status_code: 'FINISHED' }), {
          status: 200,
        });
      }
      return new Response(
        JSON.stringify({
          error: {
            message: 'Media ID is not available',
            code: 9007,
            error_subcode: 2207027,
          },
        }),
        { status: 400 },
      );
    });

    const run = await runDueScheduledPosts(db, config, adapters);
    expect(run.published).toBe(0);
    expect(run.failed).toBe(1);

    const [post] = await db
      .select()
      .from(schema.scheduledPosts)
      .where(eq(schema.scheduledPosts.id, 'sp_img_pending'));
    expect(post?.status).toBe('scheduled');
    expect(post?.metaCreationId).toBe('c_img_slow');
    expect(post?.retryCount).toBe(0);
    expect(post?.errorMessage).toBe('Waiting for Instagram to finish processing');

    const [stuck] = await db
      .select()
      .from(schema.scheduledPosts)
      .where(eq(schema.scheduledPosts.id, 'sp_img_stuck_forever'));
    expect(stuck?.status).toBe('failed');
    expect(stuck?.metaCreationId).toBeNull();
    expect(stuck?.containerCreatedAt).toBeNull();
    expect(stuck?.errorMessage).toContain('45 minutes');
    // Keeps R2 media so creator can inspect and reschedule
    expect(JSON.parse(stuck!.r2KeysJson)).toEqual(['uploads/user_1/stuck.jpg']);
  });

  it('clears metaCreationId and retries cleanly when Meta reports EXPIRED container', async () => {
    const { now } = await seedWorkspace('lifetime');
    await db.insert(schema.scheduledPosts).values({
      id: 'sp_img_expired',
      userId: 'user_1',
      igAccountId: 'acct_1',
      mediaType: 'IMAGE',
      r2KeysJson: JSON.stringify(['uploads/user_1/old.jpg']),
      caption: 'Expired image',
      scheduledAt: now - 1000,
      status: 'scheduled',
      metaCreationId: 'c_img_old',
      retryCount: 0,
      createdAt: now,
      updatedAt: now,
    });

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ status_code: 'EXPIRED' }), { status: 200 }),
    );

    const run = await runDueScheduledPosts(db, config, adapters);
    expect(run.failed).toBe(1);

    const [post] = await db
      .select()
      .from(schema.scheduledPosts)
      .where(eq(schema.scheduledPosts.id, 'sp_img_expired'));
    expect(post?.status).toBe('scheduled');
    expect(post?.metaCreationId).toBeNull();
    expect(post?.retryCount).toBe(1);
    expect(post?.errorMessage).toBe(
      'Instagram media container expired; retrying upload',
    );
  });
});
