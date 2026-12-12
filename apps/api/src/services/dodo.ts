import { Webhook } from 'standardwebhooks';
import { eq, and, isNull } from 'drizzle-orm';
import type { AppConfig, RuntimeAdapters } from '../adapters/types.js';
import type { AppDb } from '../db/index.js';
import {
  users,
  igAccounts,
  automationRules,
  payments,
  processedEvents,
} from '../db/schema.js';
import { invalidateAccountCache } from './automation.js';

interface DodoWebhookEvent {
  type: string;
  data?: {
    payment_id?: string;
    customer?: { customer_id?: string };
    total_amount?: number;
    currency?: string;
    metadata?: { user_id?: string };
  };
}

export async function handleDodoWebhook(
  db: AppDb,
  config: AppConfig,
  adapters: RuntimeAdapters,
  rawBody: string,
  headers: {
    'webhook-id': string;
    'webhook-timestamp': string;
    'webhook-signature': string;
  },
): Promise<{ status: number; body: Record<string, unknown> }> {
  if (!config.dodoWebhookSecret) {
    return { status: 500, body: { error: 'Dodo webhook secret not configured' } };
  }

  let event: DodoWebhookEvent;
  try {
    const wh = new Webhook(config.dodoWebhookSecret);
    event = wh.verify(rawBody, headers) as DodoWebhookEvent;
  } catch {
    return { status: 401, body: { error: 'Invalid Dodo webhook signature' } };
  }

  const webhookId = headers['webhook-id'];
  const claimed = await db
    .insert(processedEvents)
    .values({ eventKey: `dodo:${webhookId}`, createdAt: Date.now() })
    .onConflictDoNothing()
    .returning({ eventKey: processedEvents.eventKey });

  if (claimed.length === 0) {
    return { status: 200, body: { received: true, deduplicated: true } };
  }

  const paymentId = event.data?.payment_id ?? webhookId;
  const userId = event.data?.metadata?.user_id;
  if (!userId) {
    return { status: 200, body: { received: true, ignored: 'missing_user_id' } };
  }

  const now = Date.now();

  if (event.type === 'payment.succeeded') {
    await db
      .insert(payments)
      .values({
        id: crypto.randomUUID(),
        userId,
        dodoPaymentId: paymentId,
        amountCents: event.data?.total_amount ?? 2900,
        currency: event.data?.currency ?? 'USD',
        status: 'succeeded',
        createdAt: now,
      })
      .onConflictDoNothing();

    await db
      .update(users)
      .set({
        plan: 'lifetime',
        dodoCustomerId: event.data?.customer?.customer_id ?? null,
        dodoPaymentId: paymentId,
        upgradedAt: now,
        updatedAt: now,
      })
      .where(eq(users.id, userId));
  } else if (
    event.type === 'refund.succeeded' ||
    event.type === 'dispute.opened'
  ) {
    const nextStatus =
      event.type === 'refund.succeeded' ? 'refunded' : 'disputed';
    await db
      .update(payments)
      .set({ status: nextStatus })
      .where(eq(payments.dodoPaymentId, paymentId));

    await db
      .update(users)
      .set({ plan: 'free', updatedAt: now })
      .where(eq(users.id, userId));

    // Disable lifetime-only rule features cleanly
    await db
      .update(automationRules)
      .set({ requireFollowGate: 0, updatedAt: now })
      .where(eq(automationRules.userId, userId));

    await db
      .update(automationRules)
      .set({ isEnabled: 0, updatedAt: now })
      .where(
        and(eq(automationRules.userId, userId), isNull(automationRules.mediaId)),
      );
  }

  const accounts = await db
    .select({ igUserId: igAccounts.igUserId })
    .from(igAccounts)
    .where(eq(igAccounts.userId, userId));
  for (const a of accounts) {
    await invalidateAccountCache(adapters, a.igUserId);
  }

  return { status: 200, body: { received: true } };
}
