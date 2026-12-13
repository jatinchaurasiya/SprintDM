import { Hono } from 'hono';
import type { HonoVariables } from '../adapters/types.js';
import { verifyMetaSignature } from '../lib/crypto.js';
import { handleDodoWebhook } from '../services/dodo.js';

export const webhookRoutes = new Hono<{ Variables: HonoVariables }>();

webhookRoutes.get('/meta', (c) => {
  const mode = c.req.query('hub.mode');
  const token = c.req.query('hub.verify_token');
  const challenge = c.req.query('hub.challenge');

  if (
    c.get('config').metaWebhookVerifyToken.length > 0 &&
    mode === 'subscribe' &&
    token === c.get('config').metaWebhookVerifyToken &&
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
        reply_to?: { story?: { id?: string; url?: string } };
      };
    }>;
  }>;
}

webhookRoutes.post('/meta', async (c) => {
  const declaredLength = Number(c.req.header('content-length') ?? '0');
  if (declaredLength > 1_000_000) {
    return c.json({ error: 'Payload too large' }, 413);
  }
  const rawBody = await c.req.text();
  if (rawBody.length > 1_000_000) {
    return c.json({ error: 'Payload too large' }, 413);
  }
  const sigHeader = c.req.header('x-hub-signature-256');
  const config = c.get('config');

  if (!config.metaAppSecret) {
    return c.json({ error: 'Server misconfigured' }, 503);
  }

  const valid = await verifyMetaSignature(
    rawBody,
    sigHeader,
    config.metaAppSecret,
  );
  if (!valid) {
    return c.json({ error: 'Invalid Meta signature' }, 401);
  }

  let body: MetaWebhookBody;
  try {
    body = JSON.parse(rawBody) as MetaWebhookBody;
  } catch {
    return c.json({ error: 'Malformed JSON' }, 400);
  }

  const adapters = c.get('adapters');

  for (const entry of body.entry ?? []) {
    const igUserId = String(entry.id);

    for (const change of entry.changes ?? []) {
      if (change.field === 'comments' && change.value?.id && change.value.from?.id) {
        await adapters.enqueue({
          type: 'PROCESS_COMMENT',
          payload: {
            igUserId,
            commentId: String(change.value.id),
            mediaId: String(change.value.media?.id ?? ''),
            commenterId: String(change.value.from.id),
            commenterUsername: change.value.from.username,
            text: change.value.text ?? '',
          },
        });
      }
    }

    for (const msgEvent of entry.messaging ?? []) {
      const senderIgsid = msgEvent.sender?.id;
      if (!senderIgsid) continue;

      if (msgEvent.postback?.payload) {
        await adapters.enqueue({
          type: 'PROCESS_POSTBACK',
          payload: {
            igUserId,
            senderIgsid: String(senderIgsid),
            payload: msgEvent.postback.payload,
            mid: msgEvent.postback.mid ?? `${senderIgsid}:${Date.now()}`,
          },
        });
        continue;
      }

      if (msgEvent.message && !msgEvent.message.is_echo && msgEvent.message.mid) {
        const isStoryReply = Boolean(msgEvent.message.reply_to?.story);
        await adapters.enqueue({
          type: isStoryReply ? 'PROCESS_STORY_EVENT' : 'PROCESS_DM_KEYWORD',
          payload: {
            igUserId,
            senderIgsid: String(senderIgsid),
            mid: msgEvent.message.mid,
            text: msgEvent.message.text ?? '',
            isStoryReply,
          },
        });
      }
    }
  }

  return c.json({ received: true }, 200);
});

webhookRoutes.post('/dodo', async (c) => {
  const rawBody = await c.req.text();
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
  return c.json(result.body, result.status as 200 | 401 | 500);
});
