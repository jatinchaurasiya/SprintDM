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
import { runDueScheduledPosts } from '../services/scheduler.js';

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

describe('carousel scheduling, editing & resumable publishing', () => {
  let db: ReturnType<typeof setupInMemoryDb>;
  let config: AppConfig;
  let adapters: RuntimeAdapters;

  beforeEach(() => {
    db = setupInMemoryDb();
    config = createTestConfig();
    adapters = createTestAdapters();
    vi.restoreAllMocks();
  });

  async function seed() {
    const now = Date.now();
    await db.insert(schema.users).values({
      id: 'user_c1',
      email: 'carousel@sprintdm.site',
      name: 'Carousel Creator',
      plan: 'free',
      createdAt: now,
      updatedAt: now,
    });
    const encToken = await encryptSecret('ig_access_token_xyz', TEST_KEY);
    await db.insert(schema.igAccounts).values({
      id: 'acct_c1',
      userId: 'user_c1',
      igUserId: 'ig_c999',
      username: 'carousel_creator',
      accountType: 'CREATOR',
      accessTokenEncrypted: encToken,
      tokenExpiresAt: now + 86_400_000,
      lastRefreshedAt: now,
      isActive: 1,
      createdAt: now,
    });
    const app = createApp(() => ({
      getDb: () => db,
      getConfig: () => config,
      getAdapters: () => adapters,
    }));
    const token = await signJwt('user_c1', config.jwtSecret);
    return { app, cookie: `sprintdm_session=${token}`, now };
  }

  it('validates upload limits, slide count, duplicate keys, and formats for carousels', async () => {
    const { app, cookie, now } = await seed();

    // Reject image upload > 8 MB (Meta limit)
    const bigImgRes = await app.request('/api/scheduler/upload-url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        igAccountId: 'acct_c1',
        mediaType: 'CAROUSEL',
        contentType: 'image/jpeg',
        fileSizeBytes: 9 * 1024 * 1024,
      }),
    });
    expect(bigImgRes.status).toBe(400);

    // Reject wrong content type on single IMAGE / REELS upload-url
    const wrongTypeRes = await app.request('/api/scheduler/upload-url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        igAccountId: 'acct_c1',
        mediaType: 'IMAGE',
        contentType: 'video/mp4',
        fileSizeBytes: 1024,
      }),
    });
    expect(wrongTypeRes.status).toBe(400);

    // Reject 1-slide carousel
    const oneSlide = await app.request('/api/scheduler', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        igAccountId: 'acct_c1',
        mediaType: 'CAROUSEL',
        r2Keys: ['uploads/user_c1/s1.jpg'],
        caption: 'Only one',
        scheduledAt: now + 3_600_000,
      }),
    });
    expect(oneSlide.status).toBe(400);

    // Reject duplicate keys in same carousel
    const dupKeys = await app.request('/api/scheduler', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        igAccountId: 'acct_c1',
        mediaType: 'CAROUSEL',
        r2Keys: ['uploads/user_c1/s1.jpg', 'uploads/user_c1/s1.jpg'],
        caption: 'Dup',
        scheduledAt: now + 3_600_000,
      }),
    });
    expect(dupKeys.status).toBe(400);

    // Reject 11 slides
    const elevenKeys = Array.from(
      { length: 11 },
      (_, i) => `uploads/user_c1/s${i}.jpg`,
    );
    const elevenRes = await app.request('/api/scheduler', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        igAccountId: 'acct_c1',
        mediaType: 'CAROUSEL',
        r2Keys: elevenKeys,
        caption: 'Too many',
        scheduledAt: now + 3_600_000,
      }),
    });
    expect(elevenRes.status).toBe(400);

    // Create valid mixed photo + video carousel and verify API hides metaChildIdsJson and exposes slideCount
    const validRes = await app.request('/api/scheduler', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        igAccountId: 'acct_c1',
        mediaType: 'CAROUSEL',
        r2Keys: [
          'uploads/user_c1/cover.jpg',
          'uploads/user_c1/clip.mp4',
          'uploads/user_c1/outro.png',
        ],
        caption: 'Mixed carousel!',
        scheduledAt: now + 3_600_000,
      }),
    });
    expect(validRes.status).toBe(201);
    const validBody = (await validRes.json()) as {
      post: Record<string, unknown> & { id: string; slideCount: number; mediaUrls: string[] };
    };
    expect(validBody.post.slideCount).toBe(3);
    expect(validBody.post.mediaUrls).toHaveLength(3);
    expect(validBody.post).not.toHaveProperty('metaChildIdsJson');
    expect(validBody.post).not.toHaveProperty('metaCreationId');
  });

  it('reorders slides, resets persisted child/parent IDs, upgrades IMAGE to CAROUSEL, and binds linked rules on publish', async () => {
    const { app, cookie, now } = await seed();

    // Seed single image post
    await db.insert(schema.scheduledPosts).values({
      id: 'sp_upgrade',
      userId: 'user_c1',
      igAccountId: 'acct_c1',
      mediaType: 'IMAGE',
      r2KeysJson: JSON.stringify(['uploads/user_c1/img1.jpg']),
      caption: 'Will become carousel',
      scheduledAt: now + 3_600_000,
      status: 'scheduled',
      metaCreationId: 'stale_parent',
      metaChildIdsJson: JSON.stringify([
        { key: 'uploads/user_c1/img1.jpg', id: 'stale_child' },
      ]),
      createdAt: now,
      updatedAt: now,
    });

    // Upgrade IMAGE -> CAROUSEL reusing img1.jpg + adding vid2.mp4
    const upgradeRes = await app.request('/api/scheduler/sp_upgrade', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        mediaType: 'CAROUSEL',
        r2Keys: ['uploads/user_c1/img1.jpg', 'uploads/user_c1/vid2.mp4'],
      }),
    });
    expect(upgradeRes.status).toBe(200);
    const [afterUpgrade] = await db
      .select()
      .from(schema.scheduledPosts)
      .where(eq(schema.scheduledPosts.id, 'sp_upgrade'));
    expect(afterUpgrade?.mediaType).toBe('CAROUSEL');
    expect(afterUpgrade?.metaCreationId).toBeNull();
    expect(afterUpgrade?.metaChildIdsJson).toBeNull();

    // Link an automation rule to the scheduled carousel
    const ruleRes = await app.request('/api/rules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        igAccountId: 'acct_c1',
        name: 'Carousel DM',
        triggerType: 'comment',
        targetScope: 'specific_media',
        scheduledPostId: 'sp_upgrade',
        matchType: 'contains',
        keywords: ['slides'],
        dmText: 'Here are the slides!',
      }),
    });
    expect(ruleRes.status).toBe(201);
    const ruleJson = (await ruleRes.json()) as {
      rule: {
        id: string;
        scheduledPost: { mediaType: string; slideCount: number } | null;
      };
    };
    expect(ruleJson.rule.scheduledPost?.mediaType).toBe('CAROUSEL');
    expect(ruleJson.rule.scheduledPost?.slideCount).toBe(2);

    // Reorder slides: vid2.mp4 first, img1.jpg second
    const reorderRes = await app.request('/api/scheduler/sp_upgrade', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        r2Keys: ['uploads/user_c1/vid2.mp4', 'uploads/user_c1/img1.jpg'],
      }),
    });
    expect(reorderRes.status).toBe(200);

    // Make post due and verify resumable publish reuses already-persisted child container in exact slide order!
    await db
      .update(schema.scheduledPosts)
      .set({
        scheduledAt: now - 1000,
        metaChildIdsJson: JSON.stringify([
          { key: 'uploads/user_c1/vid2.mp4', id: 'child_vid_1' },
        ]),
      })
      .where(eq(schema.scheduledPosts.id, 'sp_upgrade'));

    const createdBodies: Array<Record<string, unknown>> = [];
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input, init) => {
        const url = String(input);
        const method = init?.method ?? 'GET';
        if (method === 'POST' && url.endsWith('/media')) {
          const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
          createdBodies.push(body);
          if (body.media_type === 'CAROUSEL') {
            return new Response(JSON.stringify({ id: 'parent_car_99' }), { status: 200 });
          }
          return new Response(JSON.stringify({ id: 'child_img_2' }), { status: 200 });
        }
        if (method === 'GET') {
          return new Response(JSON.stringify({ status_code: 'FINISHED' }), { status: 200 });
        }
        if (method === 'POST' && url.endsWith('/media_publish')) {
          return new Response(JSON.stringify({ id: 'ig_carousel_live_77' }), { status: 200 });
        }
        return new Response(JSON.stringify({}), { status: 200 });
      });

    const outcome = await runDueScheduledPosts(db, config, adapters);
    expect(outcome.published).toBe(1);
    expect(fetchSpy).toHaveBeenCalled();

    // Only slide 2 (image) should have been created; slide 1 (video) was resumed!
    expect(createdBodies).toHaveLength(2);
    expect(createdBodies[0]).toMatchObject({
      image_url: 'https://media.sprintdm.site/uploads/user_c1/img1.jpg',
      is_carousel_item: true,
    });
    expect(createdBodies[1]).toMatchObject({
      media_type: 'CAROUSEL',
      children: 'child_vid_1,child_img_2',
      caption: 'Will become carousel',
    });

    const [pubRow] = await db
      .select()
      .from(schema.scheduledPosts)
      .where(eq(schema.scheduledPosts.id, 'sp_upgrade'));
    expect(pubRow?.status).toBe('published');
    expect(pubRow?.igMediaId).toBe('ig_carousel_live_77');
    expect(pubRow?.metaChildIdsJson).toBeNull();

    const [boundRule] = await db
      .select()
      .from(schema.automationRules)
      .where(eq(schema.automationRules.id, ruleJson.rule.id));
    expect(boundRule?.mediaId).toBe('ig_carousel_live_77');
  });

  it('reports 1-based slide index on child ERROR and clears stale child/parent container IDs', async () => {
    await seed();
    const now = Date.now();
    await db.insert(schema.scheduledPosts).values({
      id: 'sp_car_err',
      userId: 'user_c1',
      igAccountId: 'acct_c1',
      mediaType: 'CAROUSEL',
      r2KeysJson: JSON.stringify([
        'uploads/user_c1/s1.jpg',
        'uploads/user_c1/s2.mp4',
      ]),
      caption: 'Broken slide 2',
      scheduledAt: now - 1000,
      status: 'scheduled',
      metaChildIdsJson: JSON.stringify([
        { key: 'uploads/user_c1/s1.jpg', id: 'c1' },
        { key: 'uploads/user_c1/s2.mp4', id: 'c2' },
      ]),
      retryCount: 2,
      createdAt: now,
      updatedAt: now,
    });

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/c1?')) {
        return new Response(JSON.stringify({ status_code: 'FINISHED' }), { status: 200 });
      }
      return new Response(
        JSON.stringify({ status_code: 'ERROR', status: 'Unsupported video codec' }),
        { status: 200 },
      );
    });

    const outcome = await runDueScheduledPosts(db, config, adapters);
    expect(outcome.failed).toBe(1);

    const [row] = await db
      .select()
      .from(schema.scheduledPosts)
      .where(eq(schema.scheduledPosts.id, 'sp_car_err'));
    expect(row?.status).toBe('failed');
    expect(row?.errorMessage).toContain('Slide 2 processing failed');
    expect(row?.metaChildIdsJson).toBeNull();
    expect(row?.metaCreationId).toBeNull();
    // Keeps R2 media so creator can replace slide 2 and retry without re-uploading slide 1
    expect(JSON.parse(row!.r2KeysJson)).toEqual([
      'uploads/user_c1/s1.jpg',
      'uploads/user_c1/s2.mp4',
    ]);
  });

  it('preserves carousel child container IDs on Meta 429 rate limit and binds rules in stale reaper', async () => {
    await seed();
    const now = Date.now();
    await db.insert(schema.scheduledPosts).values([
      {
        id: 'sp_car_429',
        userId: 'user_c1',
        igAccountId: 'acct_c1',
        mediaType: 'CAROUSEL',
        r2KeysJson: JSON.stringify([
          'uploads/user_c1/a.jpg',
          'uploads/user_c1/b.mp4',
        ]),
        caption: 'Rate limited carousel',
        scheduledAt: now - 1000,
        status: 'scheduled',
        metaChildIdsJson: JSON.stringify([
          { key: 'uploads/user_c1/a.jpg', id: 'child_a' },
          { key: 'uploads/user_c1/b.mp4', id: 'child_b' },
        ]),
        containerCreatedAt: now - 60_000,
        retryCount: 0,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'sp_stale_pub',
        userId: 'user_c1',
        igAccountId: 'acct_c1',
        mediaType: 'IMAGE',
        r2KeysJson: JSON.stringify(['uploads/user_c1/stale.jpg']),
        caption: 'Recovered caption',
        scheduledAt: now - 15 * 60_000,
        status: 'publishing',
        igMediaId: 'ig_recovered_1',
        createdAt: now - 15 * 60_000,
        updatedAt: now - 15 * 60_000,
      },
    ]);
    await db.insert(schema.automationRules).values({
      id: 'rule_stale_bind',
      userId: 'user_c1',
      igAccountId: 'acct_c1',
      name: 'Bind on recovery',
      triggerType: 'comment',
      targetScope: 'specific_media',
      scheduledPostId: 'sp_stale_pub',
      mediaId: null,
      matchType: 'any',
      dmText: 'Hey!',
      isEnabled: 1,
      createdAt: now - 20 * 60_000,
      updatedAt: now - 20 * 60_000,
    });

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { message: 'Rate limited', code: 4 } }), {
        status: 429,
      }),
    );

    const outcome = await runDueScheduledPosts(db, config, adapters);
    expect(outcome.published).toBe(1);
    expect(outcome.failed).toBe(0);

    const [carRow] = await db
      .select()
      .from(schema.scheduledPosts)
      .where(eq(schema.scheduledPosts.id, 'sp_car_429'));
    expect(carRow?.status).toBe('scheduled');
    expect(carRow?.retryCount).toBe(0);
    expect(JSON.parse(carRow!.metaChildIdsJson!)).toHaveLength(2);
    expect(carRow?.containerCreatedAt).not.toBeNull();

    const [boundRule] = await db
      .select()
      .from(schema.automationRules)
      .where(eq(schema.automationRules.id, 'rule_stale_bind'));
    expect(boundRule?.mediaId).toBe('ig_recovered_1');
  });
});
