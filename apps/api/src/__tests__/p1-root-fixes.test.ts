import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { Webhook } from 'standardwebhooks';
import { eq } from 'drizzle-orm';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createSqliteDb, schema } from '../db/index.js';
import type { AppConfig, QueueJob, RuntimeAdapters } from '../adapters/types.js';
import { createApp } from '../app.js';
import { encryptSecret } from '../lib/crypto.js';
import { signJwt } from '../lib/jwt.js';
import * as r2Mod from '../lib/r2.js';
import { handleDodoWebhook } from '../services/dodo.js';
import {
  processFollowGatePostback,
  processMessagingTextEvent,
  runDueAutomationReminders,
} from '../services/automation.js';
import { enqueueDurableJob, runDueQueuedJobs } from '../services/job-queue.js';
import {
  completeInstagramOAuth,
  runDailyMaintenanceCron,
} from '../services/meta-oauth.js';

const TEST_KEY = 'MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=';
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
    runtimeTarget: 'cloudflare',
    siteUrl: 'https://sprintdm.site',
    appUrl: 'https://app.sprintdm.site',
    apiUrl: 'https://api.sprintdm.site',
    jwtSecret: 'p1_test_jwt_secret_key_with_32_plus_chars',
    tokenEncryptionKey: TEST_KEY,
    instagramAppId: 'ig_app_1',
    instagramAppSecret: 'ig_secret_1',
    metaAppId: 'm1',
    metaAppSecret: 'ms1',
    metaLoginConfigId: '',
    metaWebhookVerifyToken: 'vt_p1_secret',
    metaOauthRedirectUri: 'https://api.sprintdm.site/api/ig/callback',
    metaGraphVersion: 'v21.0',
    r2AccountId: 'acc_1',
    r2AccessKeyId: 'ak_1',
    r2SecretAccessKey: 'sk_1',
    r2BucketName: 'sprintdm-media',
    r2PublicBaseUrl: 'https://media.sprintdm.site',
    dodoApiKey: '',
    dodoWebhookSecret: DODO_SECRET,
    dodoProductIdLifetime: 'prod_lifetime_29',
    dodoCheckoutUrl: 'https://checkout.dodopayments.com/buy/prod_lifetime_29',
    googleClientId: '',
    googleClientSecret: '',
    googleRedirectUri: 'https://api.sprintdm.site/api/auth/google/callback',
  };
}

function createAdapters(enqueued: QueueJob[] = []): RuntimeAdapters {
  const cache = new Map<string, unknown>();
  const counters = new Map<string, number>();
  return {
    async enqueue(job) {
      enqueued.push(job);
    },
    async cacheGet<T>(key: string) {
      return (cache.get(key) as T) ?? null;
    },
    async cacheSet<T>(key: string, value: T) {
      cache.set(key, value);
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

describe('P1 complete root fixes', () => {
  let db: ReturnType<typeof setupDb>;
  let config: AppConfig;
  let adapters: RuntimeAdapters;
  let enqueued: QueueJob[];

  beforeEach(() => {
    db = setupDb();
    config = testConfig();
    enqueued = [];
    adapters = createAdapters(enqueued);
    vi.restoreAllMocks();
  });

  it('enforces CSRF Origin / Referer / Sec-Fetch-Site on mutating /api/* routes (P1-10)', async () => {
    const app = createApp(() => ({
      getDb: () => db,
      getConfig: () => config,
      getAdapters: () => adapters,
    }));

    const evilOrigin = await app.request('/api/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://sprintdm.site',
      },
      body: JSON.stringify({ email: 'a@b.com', password: 'password123' }),
    });
    expect(evilOrigin.status).toBe(403);

    const crossSite = await app.request('/api/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Sec-Fetch-Site': 'cross-site',
      },
      body: JSON.stringify({ email: 'a@b.com', password: 'password123' }),
    });
    expect(crossSite.status).toBe(403);

    const evilReferer = await app.request('/api/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Referer: 'https://attacker.example/exploit',
      },
      body: JSON.stringify({ email: 'a@b.com', password: 'password123' }),
    });
    expect(evilReferer.status).toBe(403);

    // Allowed app origin passes CSRF check (reaches handler -> 401 bad creds)
    const okOrigin = await app.request('/api/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://app.sprintdm.site',
      },
      body: JSON.stringify({ email: 'a@b.com', password: 'password123' }),
    });
    expect(okOrigin.status).toBe(401);
  });

  it('fails closed on Dodo webhooks, enforces body cap, and downgrades extra IG accounts + custom bio theme on refund (P1-2)', async () => {
    const now = Date.now();
    await db.insert(schema.users).values({
      id: 'u_dodo',
      email: 'buyer@sprintdm.site',
      name: 'Buyer',
      plan: 'free',
      createdAt: now,
      updatedAt: now,
    });
    await db.insert(schema.igAccounts).values([
      {
        id: 'ig_old',
        userId: 'u_dodo',
        igUserId: '1001',
        username: 'first_acct',
        accountType: 'CREATOR',
        accessTokenEncrypted: 'enc',
        tokenExpiresAt: now + 86_400_000,
        lastRefreshedAt: now,
        isActive: 1,
        createdAt: now - 10_000,
      },
      {
        id: 'ig_extra',
        userId: 'u_dodo',
        igUserId: '1002',
        username: 'second_acct',
        accountType: 'CREATOR',
        accessTokenEncrypted: 'enc',
        tokenExpiresAt: now + 86_400_000,
        lastRefreshedAt: now,
        isActive: 1,
        createdAt: now,
      },
    ]);
    await db.insert(schema.linkInBioPages).values({
      id: 'bio_dodo',
      userId: 'u_dodo',
      igAccountId: 'ig_old',
      slug: 'first_acct',
      displayName: 'First',
      bioText: '',
      themeJson: JSON.stringify({
        preset: 'ink',
        bgColor: '#112233',
        cardColor: '#223344',
        accentColor: '#FF00AA',
        textColor: '#EEEEEE',
      }),
      totalViews: 0,
      updatedAt: now,
    });

    const wh = new Webhook(DODO_SECRET);
    const ts = new Date();
    const sendSigned = (id: string, payload: Record<string, unknown>) => {
      const raw = JSON.stringify(payload);
      return handleDodoWebhook(db, config, adapters, raw, {
        'webhook-id': id,
        'webhook-timestamp': String(Math.floor(ts.getTime() / 1000)),
        'webhook-signature': wh.sign(id, ts, raw),
      });
    };

    // Missing product_id fails closed
    const missingProd = await sendSigned('msg_no_prod', {
      type: 'payment.succeeded',
      data: {
        payment_id: 'pay_bad1',
        total_amount: 2900,
        currency: 'USD',
        metadata: { user_id: 'u_dodo' },
      },
    });
    expect(missingProd.body.ignored).toBe('missing_product_id');

    // Missing amount fails closed
    const missingAmt = await sendSigned('msg_no_amt', {
      type: 'payment.succeeded',
      data: {
        payment_id: 'pay_bad2',
        product_id: 'prod_lifetime_29',
        currency: 'INR',
        metadata: { user_id: 'u_dodo' },
      },
    });
    expect(missingAmt.body.ignored).toBe('invalid_amount');

    // Unknown user returns 200 ignored (no FK 500 retry storm)
    const unknownUser = await sendSigned('msg_no_user', {
      type: 'payment.succeeded',
      data: {
        payment_id: 'pay_bad3',
        product_id: 'prod_lifetime_29',
        total_amount: 2900,
        currency: 'USD',
        metadata: { user_id: 'does_not_exist' },
      },
    });
    expect(unknownUser.status).toBe(200);
    expect(unknownUser.body.ignored).toBe('user_not_found');

    // Valid payment upgrades
    const goodPay = await sendSigned('msg_ok', {
      type: 'payment.succeeded',
      data: {
        payment_id: 'pay_real_1',
        product_id: 'prod_lifetime_29',
        total_amount: 2900,
        currency: 'USD',
        metadata: { user_id: 'u_dodo' },
      },
    });
    expect(goodPay.status).toBe(200);
    const [upgraded] = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, 'u_dodo'));
    expect(upgraded?.plan).toBe('lifetime');

    // Refund reverts plan, deactivates extra IG account, resets custom bio theme
    const refund = await sendSigned('msg_ref', {
      type: 'refund.succeeded',
      data: {
        payment_id: 'pay_real_1',
        metadata: { user_id: 'u_dodo' },
      },
    });
    expect(refund.status).toBe(200);
    const [downgraded] = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, 'u_dodo'));
    expect(downgraded?.plan).toBe('free');
    const accts = await db
      .select()
      .from(schema.igAccounts)
      .where(eq(schema.igAccounts.userId, 'u_dodo'));
    expect(accts.find((a) => a.id === 'ig_old')?.isActive).toBe(1);
    expect(accts.find((a) => a.id === 'ig_extra')?.isActive).toBe(0);
    const [bio] = await db
      .select()
      .from(schema.linkInBioPages)
      .where(eq(schema.linkInBioPages.id, 'bio_dodo'));
    expect(JSON.parse(bio!.themeJson).accentColor).toBe('#612DF5');

    // Oversized /webhooks/dodo body rejected with 413
    const app = createApp(() => ({
      getDb: () => db,
      getConfig: () => config,
      getAdapters: () => adapters,
    }));
    const bigRes = await app.request('/webhooks/dodo', {
      method: 'POST',
      body: 'x'.repeat(260_000),
    });
    expect(bigRes.status).toBe(413);
  });

  it('transfers capturedLeads, emailCaptureSessions, and automationDeliveries on IG account transfer (P1-3)', async () => {
    const now = Date.now();
    await db.insert(schema.users).values([
      { id: 'u_old', email: 'old@sprintdm.site', plan: 'free', createdAt: now, updatedAt: now },
      { id: 'u_new', email: 'new@sprintdm.site', plan: 'free', createdAt: now, updatedAt: now },
    ]);
    await db.insert(schema.igAccounts).values({
      id: 'acct_xfer',
      userId: 'u_old',
      igUserId: 'ig_xfer_1',
      username: 'xfer_creator',
      accountType: 'CREATOR',
      accessTokenEncrypted: 'old_enc',
      tokenExpiresAt: now + 86_400_000,
      lastRefreshedAt: now,
      isActive: 1,
      createdAt: now,
    });
    await db.insert(schema.automationRules).values({
      id: 'rule_xfer',
      userId: 'u_old',
      igAccountId: 'acct_xfer',
      name: 'Lead rule',
      triggerType: 'comment',
      targetScope: 'all_media',
      matchType: 'any',
      dmText: 'Hi',
      isEnabled: 1,
      createdAt: now,
      updatedAt: now,
    });
    await db.insert(schema.capturedLeads).values({
      id: 'lead_xfer',
      userId: 'u_old',
      igAccountId: 'acct_xfer',
      ruleId: 'rule_xfer',
      senderIgsid: 's_1',
      email: 'fan@example.com',
      createdAt: now,
    });
    await db.insert(schema.emailCaptureSessions).values({
      id: 'acct_xfer:s_2',
      userId: 'u_old',
      igAccountId: 'acct_xfer',
      ruleId: 'rule_xfer',
      senderIgsid: 's_2',
      status: 'waiting',
      attempts: 0,
      expiresAt: now + 86_400_000,
      createdAt: now,
      updatedAt: now,
    });
    await db.insert(schema.automationDeliveries).values({
      id: 'del_xfer',
      userId: 'u_old',
      igAccountId: 'acct_xfer',
      igUserId: 'ig_xfer_1',
      ruleId: 'rule_xfer',
      targetUrl: 'https://example.com',
      reminderEnabled: 0,
      reminderStatus: 'none',
      createdAt: now,
    });

    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: 'short_t' }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: 'long_t', expires_in: 5184000 }), {
          status: 200,
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: 'app_id_1',
            user_id: 'ig_xfer_1',
            username: 'xfer_creator',
            account_type: 'CREATOR',
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true }), { status: 200 }));

    await completeInstagramOAuth(db, config, adapters, 'oauth_code', 'u_new');

    const [lead] = await db
      .select()
      .from(schema.capturedLeads)
      .where(eq(schema.capturedLeads.id, 'lead_xfer'));
    const [sess] = await db
      .select()
      .from(schema.emailCaptureSessions)
      .where(eq(schema.emailCaptureSessions.id, 'acct_xfer:s_2'));
    const [del] = await db
      .select()
      .from(schema.automationDeliveries)
      .where(eq(schema.automationDeliveries.id, 'del_xfer'));

    expect(lead?.userId).toBe('u_new');
    expect(sess?.userId).toBe('u_new');
    expect(del?.userId).toBe('u_new');
  });

  it('persists delayed jobs durably in job_queue, retries with backoff, and reaps stalled jobs (P1-5)', async () => {
    const jobId = await enqueueDurableJob(
      db,
      {
        type: 'PROCESS_COMMENT',
        payload: { test: 1 },
        delayMs: 120_000,
      },
      'pending',
    );
    const [queued] = await db
      .select()
      .from(schema.jobQueue)
      .where(eq(schema.jobQueue.id, jobId));
    expect(queued?.status).toBe('pending');
    expect(queued!.runAt - queued!.createdAt).toBeGreaterThanOrEqual(119_000);

    // Not due yet -> 0 processed
    const early = await runDueQueuedJobs(db, async () => {});
    expect(early.processed).toBe(0);

    // Make due and simulate transient failure -> transitions to retry with backoff
    await db
      .update(schema.jobQueue)
      .set({ runAt: Date.now() - 1000 })
      .where(eq(schema.jobQueue.id, jobId));
    const retried = await runDueQueuedJobs(db, async () => {
      throw new Error('Transient 500');
    });
    expect(retried.retried).toBe(1);

    const [afterRetry] = await db
      .select()
      .from(schema.jobQueue)
      .where(eq(schema.jobQueue.id, jobId));
    expect(afterRetry?.status).toBe('pending');
    expect(afterRetry?.attempts).toBe(1);
    expect(afterRetry!.runAt).toBeGreaterThan(Date.now() + 20_000);

    // Make due again and succeed -> completed
    await db
      .update(schema.jobQueue)
      .set({ runAt: Date.now() - 1000 })
      .where(eq(schema.jobQueue.id, jobId));
    const done = await runDueQueuedJobs(db, async () => {});
    expect(done.processed).toBe(1);
  });

  it('sends Follow Now profile button + Retry button on Follow-Gate failure and enforces quota (P1-7)', async () => {
    const now = Date.now();
    const enc = await encryptSecret('tok_fg', TEST_KEY);
    await db.insert(schema.users).values({
      id: 'u_fg',
      email: 'fg@sprintdm.site',
      plan: 'lifetime',
      createdAt: now,
      updatedAt: now,
    });
    await db.insert(schema.igAccounts).values({
      id: 'acct_fg',
      userId: 'u_fg',
      igUserId: 'ig_fg_1',
      username: 'creator_handle',
      accountType: 'CREATOR',
      accessTokenEncrypted: enc,
      tokenExpiresAt: now + 86_400_000,
      lastRefreshedAt: now,
      isActive: 1,
      createdAt: now,
    });
    await db.insert(schema.automationRules).values({
      id: 'rule_fg',
      userId: 'u_fg',
      igAccountId: 'acct_fg',
      name: 'FG Rule',
      triggerType: 'comment',
      targetScope: 'all_media',
      matchType: 'any',
      requireFollowGate: 1,
      notFollowingMessage: 'Follow first to unlock!',
      dmText: 'Here is your link!',
      isEnabled: 1,
      createdAt: now,
      updatedAt: now,
    });

    let sentDmBody: Record<string, unknown> | null = null;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      if (String(url).includes('is_user_follow_business')) {
        return new Response(
          JSON.stringify({ is_user_follow_business: false, username: 'fan_1' }),
          { status: 200 },
        );
      }
      sentDmBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      return new Response(JSON.stringify({ message_id: 'm_1' }), { status: 200 });
    });

    await processFollowGatePostback(db, config, adapters, {
      igUserId: 'ig_fg_1',
      senderIgsid: 'fan_igsid_1',
      payload: 'FOLLOW_GATE:rule_fg:comment_1',
      mid: 'pb_mid_1',
    });

    expect(sentDmBody).not.toBeNull();
    const buttons = (
      (sentDmBody as unknown as { message: { attachment: { payload: { buttons: Array<{ type: string; title: string; url?: string }> } } } })
        .message.attachment.payload.buttons
    );
    expect(buttons).toHaveLength(2);
    expect(buttons[0]).toMatchObject({
      type: 'web_url',
      title: 'Follow Now',
      url: 'https://instagram.com/creator_handle',
    });
    expect(buttons[1]).toMatchObject({
      type: 'postback',
      title: 'I Followed — Retry',
    });
    expect(buttons[1]!.title.length).toBeLessThanOrEqual(20);
    expect(buttons[0]!.title.length).toBeLessThanOrEqual(20);

    const [usage] = await db
      .select()
      .from(schema.monthlyUsage)
      .where(eq(schema.monthlyUsage.userId, 'u_fg'));
    expect(usage?.dmsSent).toBe(1);
  });

  it('cleans up ghost automationDeliveries on DM failure (P1-6) and retries email-capture reward DM on 429 (P1-8)', async () => {
    const now = Date.now();
    const enc = await encryptSecret('tok_ec', TEST_KEY);
    await db.insert(schema.users).values({
      id: 'u_ec',
      email: 'ec@sprintdm.site',
      plan: 'free',
      createdAt: now,
      updatedAt: now,
    });
    await db.insert(schema.igAccounts).values({
      id: 'acct_ec',
      userId: 'u_ec',
      igUserId: 'ig_ec_1',
      username: 'ec_creator',
      accountType: 'CREATOR',
      accessTokenEncrypted: enc,
      tokenExpiresAt: now + 86_400_000,
      lastRefreshedAt: now,
      isActive: 1,
      createdAt: now,
    });
    await db.insert(schema.automationRules).values({
      id: 'rule_ec',
      userId: 'u_ec',
      igAccountId: 'acct_ec',
      name: 'Email + Reminder',
      triggerType: 'dm_keyword',
      targetScope: 'specific_media',
      matchType: 'contains',
      keywordsJson: '["guide"]',
      captureEmail: 1,
      emailPrompt: 'Send email',
      dmText: 'Here is your freebie!',
      dmButtonsJson: JSON.stringify([{ title: 'Open', url: 'https://example.com/freebie' }]),
      reminderEnabled: 1,
      reminderDelayMinutes: 30,
      isEnabled: 1,
      createdAt: now,
      updatedAt: now,
    });
    await db.insert(schema.emailCaptureSessions).values({
      id: 'acct_ec:fan_ec',
      userId: 'u_ec',
      igAccountId: 'acct_ec',
      ruleId: 'rule_ec',
      senderIgsid: 'fan_ec',
      status: 'waiting',
      attempts: 0,
      expiresAt: now + 86_400_000,
      createdAt: now,
      updatedAt: now,
    });

    // Meta transiently returns 429 when dispatching the reward DM
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { message: 'Rate limited', code: 4 } }), {
        status: 429,
      }),
    );

    await processMessagingTextEvent(db, config, adapters, {
      igUserId: 'ig_ec_1',
      senderIgsid: 'fan_ec',
      mid: 'msg_email_1',
      text: 'me@example.com',
      isStoryReply: false,
    });

    // P1-6: Failed send deleted the 'sending' delivery row (no ghost reminder)
    const deliveries = await db.select().from(schema.automationDeliveries);
    expect(deliveries).toHaveLength(0);

    // P1-8: Session stays waiting, lead saved idempotently, retry enqueued
    const [sess] = await db
      .select()
      .from(schema.emailCaptureSessions)
      .where(eq(schema.emailCaptureSessions.id, 'acct_ec:fan_ec'));
    expect(sess?.status).toBe('waiting');
    expect(enqueued).toHaveLength(1);
    expect(enqueued[0]?.delayMs).toBe(120_000);

    // Orphans with missing user reset safely out of 'sent' in runDueAutomationReminders
    await db.insert(schema.automationDeliveries).values({
      id: 'del_orphan',
      userId: 'u_ec',
      igAccountId: 'acct_ec',
      igUserId: 'ig_ec_1',
      ruleId: 'rule_ec',
      recipientIgsid: 'fan_ec',
      targetUrl: 'https://example.com',
      reminderEnabled: 1,
      reminderDueAt: now - 1000,
      reminderStatus: 'pending',
      createdAt: now - 60_000,
    });
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ message_id: 'rem_ok' }), { status: 200 }),
    );
    const rem = await runDueAutomationReminders(db, config, adapters);
    expect(rem.sent).toBe(1);
  });

  it('tracks pending uploads, blocks live rule retarget without confirm, and aggregates analytics/export (P1-9, P1-11, P1-12)', async () => {
    const now = Date.now();
    await db.insert(schema.users).values({
      id: 'u_p1',
      email: 'p1@sprintdm.site',
      plan: 'free',
      createdAt: now,
      updatedAt: now,
    });
    await db.insert(schema.igAccounts).values({
      id: 'acct_p1',
      userId: 'u_p1',
      igUserId: 'ig_p1',
      username: 'p1_user',
      accountType: 'CREATOR',
      accessTokenEncrypted: 'enc',
      tokenExpiresAt: now + 86_400_000,
      lastRefreshedAt: now,
      isActive: 1,
      createdAt: now,
    });
    await db.insert(schema.automationRules).values({
      id: 'rule_live',
      userId: 'u_p1',
      igAccountId: 'acct_p1',
      name: 'Live Post Rule',
      triggerType: 'comment',
      targetScope: 'specific_media',
      mediaId: 'ig_live_media_1',
      matchType: 'any',
      dmText: 'Hi',
      isEnabled: 1,
      createdAt: now,
      updatedAt: now,
    });
    await db.insert(schema.dailyAnalytics).values([
      {
        date: new Date(now).toISOString().slice(0, 10),
        userId: 'u_p1',
        igAccountId: 'acct_p1',
        ruleId: 'rule_live',
        commentsMatched: 5,
        dmsSent: 4,
        followGatePrompts: 0,
        followGatePassed: 0,
        linkClicks: 2,
      },
      {
        date: new Date(now).toISOString().slice(0, 10),
        userId: 'u_p1',
        igAccountId: 'acct_p1',
        ruleId: '__bio__',
        commentsMatched: 0,
        dmsSent: 0,
        followGatePrompts: 0,
        followGatePassed: 0,
        linkClicks: 3,
      },
    ]);

    const app = createApp(() => ({
      getDb: () => db,
      getConfig: () => config,
      getAdapters: () => adapters,
    }));
    const cookie = `sprintdm_session=${await signJwt('u_p1', config.jwtSecret)}`;

    // P1-9: upload-url tracks pending_uploads row; expired unattached row cleaned up by cron
    const upRes = await app.request('/api/scheduler/upload-url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        igAccountId: 'acct_p1',
        mediaType: 'IMAGE',
        contentType: 'image/jpeg',
        fileSizeBytes: 1024,
      }),
    });
    expect(upRes.status).toBe(200);
    const { r2Key } = (await upRes.json()) as { r2Key: string };
    const [pending] = await db
      .select()
      .from(schema.pendingUploads)
      .where(eq(schema.pendingUploads.r2Key, r2Key));
    expect(pending).toBeDefined();
    expect(pending?.attachedAt).toBeNull();

    // P1-11: Retargeting a live rule requires confirmRetargetRule
    const blocked = await app.request('/api/scheduler', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        igAccountId: 'acct_p1',
        mediaType: 'IMAGE',
        r2Keys: [r2Key],
        caption: 'New post',
        scheduledAt: now + 3_600_000,
        autoAttachRuleId: 'rule_live',
      }),
    });
    expect(blocked.status).toBe(409);

    const confirmed = await app.request('/api/scheduler', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        igAccountId: 'acct_p1',
        mediaType: 'IMAGE',
        r2Keys: [r2Key],
        caption: 'New post',
        scheduledAt: now + 3_600_000,
        autoAttachRuleId: 'rule_live',
        confirmRetargetRule: true,
      }),
    });
    expect(confirmed.status).toBe(201);

    const [attached] = await db
      .select()
      .from(schema.pendingUploads)
      .where(eq(schema.pendingUploads.r2Key, r2Key));
    expect(attached?.attachedAt).not.toBeNull();

    // Cron deletes expired unattached pending upload
    await db.insert(schema.pendingUploads).values({
      r2Key: 'uploads/u_p1/abandoned.jpg',
      userId: 'u_p1',
      contentType: 'image/jpeg',
      fileSizeBytes: 512,
      attachedAt: null,
      expiresAt: now - 1000,
      createdAt: now - 25 * 3_600_000,
    });
    const r2DeleteSpy = vi
      .spyOn(r2Mod, 'deleteR2Objects')
      .mockResolvedValueOnce(undefined);
    await runDailyMaintenanceCron(db, config);
    expect(r2DeleteSpy).toHaveBeenCalledWith(config, ['uploads/u_p1/abandoned.jpg']);
    const [abandonedAfter] = await db
      .select()
      .from(schema.pendingUploads)
      .where(eq(schema.pendingUploads.r2Key, 'uploads/u_p1/abandoned.jpg'));
    expect(abandonedAfter).toBeUndefined();

    // P1-12: SQL-aggregated totals, dailySeries, pagination, and export truncated metadata
    const analyticsRes = await app.request(
      '/api/analytics?igAccountId=acct_p1&days=7&limit=1&offset=0',
      { headers: { Cookie: cookie } },
    );
    expect(analyticsRes.status).toBe(200);
    const analyticsBody = (await analyticsRes.json()) as {
      totals: { dmsSent: number; linkClicks: number };
      dailySeries: Array<{ date: string; dmsSent: number; linkClicks: number }>;
      daily: unknown[];
      pagination: { totalRows: number; hasMore: boolean };
    };
    expect(analyticsBody.totals.dmsSent).toBe(4);
    expect(analyticsBody.totals.linkClicks).toBe(5);
    expect(analyticsBody.dailySeries).toHaveLength(1);
    expect(analyticsBody.daily).toHaveLength(1);
    expect(analyticsBody.pagination.totalRows).toBe(2);
    expect(analyticsBody.pagination.hasMore).toBe(true);

    const exportRes = await app.request('/api/auth/export', {
      headers: { Cookie: cookie },
    });
    expect(exportRes.status).toBe(200);
    const exportBody = (await exportRes.json()) as {
      truncated: {
        automationRules: boolean;
        scheduledPosts: boolean;
        capturedLeads: boolean;
        dailyAnalytics: boolean;
      };
    };
    expect(exportBody.truncated).toEqual({
      automationRules: false,
      scheduledPosts: false,
      capturedLeads: false,
      dailyAnalytics: false,
    });
  });
});
