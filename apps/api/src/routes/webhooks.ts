import { Hono } from 'hono';
import { eq } from 'drizzle-orm';
import type { HonoVariables, RuntimeAdapters } from '../adapters/types.js';
import type { AppDb } from '../db/index.js';
import { processedEvents, webhookEvents } from '../db/schema.js';
import { constantTimeEqual, verifyMetaSignature } from '../lib/crypto.js';
import { handleDodoWebhook } from '../services/dodo.js';

export const webhookRoutes = new Hono<{ Variables: HonoVariables }>();

const MAX_META_WEBHOOK_BYTES = 1_000_000;
const MAX_DODO_WEBHOOK_BYTES = 256_000;
const textEncoder = new TextEncoder();

async function readTextWithByteLimit(
  req: Request,
  maxBytes: number,
): Promise<string | null> {
  const declared = Number(req.headers.get('content-length') ?? '0');
  if (Number.isFinite(declared) && declared > maxBytes) {
    return null;
  }
  if (!req.body) {
    const text = await req.text();
    return new TextEncoder().encode(text).byteLength > maxBytes ? null : text;
  }
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel().catch(() => {});
          return null;
        }
        chunks.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(merged);
}

async function computePostbackFallbackMid(
  igUserId: string,
  senderIgsid: string,
  payload: string,
): Promise<string> {
  const minuteBucket = Math.floor(Date.now() / 60_000);
  const raw = `${igUserId}:${senderIgsid}:${payload}:${minuteBucket}`;
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(raw),
  );
  const hex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 24);
  return `pb_${hex}`;
}

async function recordWebhookEvent(
  db: AppDb,
  params: {
    igUserId?: string | null;
    eventKind: string;
    outcome: string;
    detail?: string | null;
  },
): Promise<void> {
  try {
    await db.insert(webhookEvents).values({
      id: crypto.randomUUID(),
      igUserId: params.igUserId ?? null,
      eventKind: params.eventKind,
      outcome: params.outcome,
      detail: params.detail ? params.detail.slice(0, 240) : null,
      createdAt: Date.now(),
    });
  } catch (err) {
    console.warn('[webhook] Failed to write webhook_events row:', err);
  }
}

async function shouldEnqueueIngressEvent(
  db: AppDb,
  adapters: RuntimeAdapters,
  ingressKey: string,
  processedEventKey: string,
): Promise<boolean> {
  if (await adapters.cacheGet<number>(ingressKey)) {
    return false;
  }
  const [alreadyProcessed] = await db
    .select({ eventKey: processedEvents.eventKey })
    .from(processedEvents)
    .where(eq(processedEvents.eventKey, processedEventKey))
    .limit(1);
  if (alreadyProcessed) {
    await adapters.cacheSet(ingressKey, 1, 300);
    return false;
  }
  return true;
}

async function markIngressBurstCache(
  adapters: RuntimeAdapters,
  ingressKey: string,
): Promise<void> {
  await adapters.cacheSet(ingressKey, 1, 15);
}

webhookRoutes.get('/meta', (c) => {
  const mode = c.req.query('hub.mode');
  const token = c.req.query('hub.verify_token') ?? '';
  const challenge = c.req.query('hub.challenge');
  const expected = c.get('config').metaWebhookVerifyToken;

  if (
    expected.length > 0 &&
    mode === 'subscribe' &&
    constantTimeEqual(textEncoder.encode(token), textEncoder.encode(expected)) &&
    challenge
  ) {
    return c.text(challenge, 200);
  }
  return c.text('Forbidden', 403);
});

interface MetaWebhookBody {
  object?: string;
  entry?: Array<{
    id: string;
    changes?: Array<{
      field: string;
      value: {
        id?: string;
        text?: string;
        from?: { id?: string; username?: string };
        media?: { id?: string };
      };
    }>;
    messaging?: Array<{
      sender?: { id?: string };
      recipient?: { id?: string };
      postback?: { mid?: string; payload?: string };
      message?: {
        mid?: string;
        text?: string;
        is_echo?: boolean;
        is_deleted?: boolean;
        reply_to?: { story?: { id?: string; url?: string } };
      };
    }>;
  }>;
}

webhookRoutes.post('/meta', async (c) => {
  const rawBody = await readTextWithByteLimit(c.req.raw, MAX_META_WEBHOOK_BYTES);
  if (rawBody === null) {
    return c.json({ error: 'Payload too large' }, 413);
  }
  const sigHeader = c.req.header('x-hub-signature-256');
  const config = c.get('config');
  const db = c.get('db');
  const adapters = c.get('adapters');

  const candidateSecrets = [config.metaAppSecret, config.instagramAppSecret].filter(
    (s) => s.length > 0,
  );
  if (candidateSecrets.length === 0) {
    return c.json({ error: 'Server misconfigured' }, 503);
  }

  let valid = false;
  for (const secret of candidateSecrets) {
    if (await verifyMetaSignature(rawBody, sigHeader, secret)) {
      valid = true;
      break;
    }
  }
  if (!valid) {
    // P1-4: Never write unauthenticated invalid-signature traffic to D1
    // (prevents unauthenticated write-amplification DoS).
    console.warn(
      `[webhook] Rejected POST /webhooks/meta: invalid signature (headerPresent=${Boolean(sigHeader)})`,
    );
    return c.json({ error: 'Invalid Meta signature' }, 401);
  }

  let body: MetaWebhookBody;
  try {
    body = JSON.parse(rawBody) as MetaWebhookBody;
  } catch {
    return c.json({ error: 'Malformed JSON' }, 400);
  }

  const tasks: Array<() => Promise<void>> = [];

  for (const entry of body.entry ?? []) {
    const igUserId = String(entry.id);

    for (const change of entry.changes ?? []) {
      if (change.field === 'comments' && change.value?.id) {
        const commentId = String(change.value.id);
        const mediaId = String(change.value.media?.id ?? '');
        if (!change.value.from?.id) {
          console.warn(
            `[webhook] Comment ${commentId} on entry ${igUserId} missing value.from.id`,
          );
          continue;
        }
        const commenterId = String(change.value.from.id);
        const commenterUsername = change.value.from.username;
        const text = change.value.text ?? '';
        tasks.push(async () => {
          const ingressKey = `ingress:comment:${commentId}`;
          const shouldEnqueue = await shouldEnqueueIngressEvent(
            db,
            adapters,
            ingressKey,
            `meta:comment:${commentId}`,
          );
          if (!shouldEnqueue) return;

          await adapters.enqueue({
            type: 'PROCESS_COMMENT',
            payload: {
              igUserId,
              commentId,
              mediaId,
              commenterId,
              commenterUsername,
              text,
            },
          });
          await markIngressBurstCache(adapters, ingressKey);
          await recordWebhookEvent(db, {
            igUserId,
            eventKind: 'comment',
            outcome: 'enqueued',
            detail: `comment=${commentId} media=${mediaId}`,
          });
        });
      }
    }

    for (const msgEvent of entry.messaging ?? []) {
      const senderIgsid = msgEvent.sender?.id;
      if (!senderIgsid) continue;

      if (msgEvent.postback?.payload) {
        const payload = msgEvent.postback.payload;
        const providedMid = msgEvent.postback.mid;
        tasks.push(async () => {
          const mid =
            providedMid ||
            (await computePostbackFallbackMid(
              igUserId,
              String(senderIgsid),
              payload,
            ));
          const ingressKey = `ingress:postback:${mid}`;
          const shouldEnqueue = await shouldEnqueueIngressEvent(
            db,
            adapters,
            ingressKey,
            `meta:postback:${mid}`,
          );
          if (!shouldEnqueue) return;

          await adapters.enqueue({
            type: 'PROCESS_POSTBACK',
            payload: {
              igUserId,
              senderIgsid: String(senderIgsid),
              payload,
              mid,
            },
          });
          await markIngressBurstCache(adapters, ingressKey);
          await recordWebhookEvent(db, {
            igUserId,
            eventKind: 'postback',
            outcome: 'enqueued',
            detail: `mid=${mid}`,
          });
        });
        continue;
      }

      if (
        msgEvent.message &&
        !msgEvent.message.is_echo &&
        !msgEvent.message.is_deleted &&
        msgEvent.message.mid
      ) {
        const mid = msgEvent.message.mid;
        const text = msgEvent.message.text ?? '';
        const isStoryReply = Boolean(msgEvent.message.reply_to?.story);
        tasks.push(async () => {
          const ingressKey = `ingress:msg:${mid}`;
          const shouldEnqueue = await shouldEnqueueIngressEvent(
            db,
            adapters,
            ingressKey,
            `meta:msg:${mid}`,
          );
          if (!shouldEnqueue) return;

          await adapters.enqueue({
            type: isStoryReply ? 'PROCESS_STORY_EVENT' : 'PROCESS_DM_KEYWORD',
            payload: {
              igUserId,
              senderIgsid: String(senderIgsid),
              mid,
              text,
              isStoryReply,
            },
          });
          await markIngressBurstCache(adapters, ingressKey);
          await recordWebhookEvent(db, {
            igUserId,
            eventKind: isStoryReply ? 'story_reply' : 'dm',
            outcome: 'enqueued',
            detail: `mid=${mid}`,
          });
        });
      }
    }
  }

  // Process webhook batch items in bounded parallel chunks to avoid Meta timeout on viral spikes.
  const BATCH_SIZE = 10;
  for (let i = 0; i < tasks.length; i += BATCH_SIZE) {
    const slice = tasks.slice(i, i + BATCH_SIZE);
    await Promise.all(slice.map((fn) => fn()));
  }

  return c.json({ received: true }, 200);
});

webhookRoutes.post('/dodo', async (c) => {
  const rawBody = await readTextWithByteLimit(c.req.raw, MAX_DODO_WEBHOOK_BYTES);
  if (rawBody === null) {
    return c.json({ error: 'Payload too large' }, 413);
  }
  const headers = {
    'webhook-id': c.req.header('webhook-id') ?? '',
    'webhook-timestamp': c.req.header('webhook-timestamp') ?? '',
    'webhook-signature': c.req.header('webhook-signature') ?? '',
  };

  const result = await handleDodoWebhook(
    c.get('db'),
    c.get('config'),
    c.get('adapters'),
    rawBody,
    headers,
  );
  return c.json(result.body, result.status as 200 | 400 | 401 | 500);
});
