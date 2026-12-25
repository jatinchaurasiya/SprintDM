import { Webhook } from 'standardwebhooks';
import { eq, and, asc, ne } from 'drizzle-orm';
import {
  BIO_THEME_PRESETS,
  PLAN_POLICIES,
  type BioThemePresetId,
} from '@sprintdm/shared';
import type { AppConfig, RuntimeAdapters } from '../adapters/types.js';
import type { AppDb } from '../db/index.js';
import {
  users,
  igAccounts,
  automationRules,
  linkInBioPages,
  payments,
  processedEvents,
} from '../db/schema.js';
import { safeJsonParse } from '../lib/db-errors.js';
import { invalidateAccountCache } from './automation.js';

interface DodoWebhookEvent {
  type: string;
  data?: {
    payment_id?: string;
    product_id?: string;
    product_cart?: Array<{ product_id?: string }>;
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

  const webhookId = headers['webhook-id']?.trim();
  if (!webhookId) {
    return { status: 400, body: { error: 'Missing webhook-id header' } };
  }

  const userId = event.data?.metadata?.user_id;
  if (!userId) {
    return { status: 200, body: { received: true, ignored: 'missing_user_id' } };
  }

  const dedupKey = `dodo:${webhookId}`;
  const [alreadySeen] = await db
    .select({ eventKey: processedEvents.eventKey })
    .from(processedEvents)
    .where(eq(processedEvents.eventKey, dedupKey))
    .limit(1);
  if (alreadySeen) {
    return { status: 200, body: { received: true, deduplicated: true } };
  }

  // Claim dedup ONLY after successful processing: a transient failure above
  // must remain retryable by Dodo redelivery (processing is idempotent —
  // payments insert is onConflictDoNothing and the user update is absolute).
  const markProcessed = async (): Promise<void> => {
    await db
      .insert(processedEvents)
      .values({ eventKey: dedupKey, createdAt: Date.now() })
      .onConflictDoNothing();
  };

  const now = Date.now();
  const realPaymentId = event.data?.payment_id;

  const [targetUser] = await db
    .select({ id: users.id, dodoPaymentId: users.dodoPaymentId })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!targetUser) {
    await markProcessed();
    return { status: 200, body: { received: true, ignored: 'user_not_found' } };
  }

  if (event.type === 'payment.succeeded') {
    if (!realPaymentId) {
      await markProcessed();
      return { status: 200, body: { received: true, ignored: 'missing_payment_id' } };
    }

    // Fail closed on product validation whenever DODO_PRODUCT_ID_LIFETIME is configured.
    const expectedProduct = config.dodoProductIdLifetime?.trim();
    const actualProduct =
      event.data?.product_id ?? event.data?.product_cart?.[0]?.product_id;
    if (expectedProduct && actualProduct !== expectedProduct) {
      await markProcessed();
      return {
        status: 200,
        body: {
          received: true,
          ignored: actualProduct ? 'wrong_product' : 'missing_product_id',
        },
      };
    }

    // Fail closed on missing, non-positive, or underpaid amounts.
    const amount = event.data?.total_amount;
    const currency = (event.data?.currency ?? '').toUpperCase();
    if (
      typeof amount !== 'number' ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      !currency
    ) {
      await markProcessed();
      return { status: 200, body: { received: true, ignored: 'invalid_amount' } };
    }
    if (currency === 'USD' && amount < 2900) {
      await markProcessed();
      return { status: 200, body: { received: true, ignored: 'amount_mismatch' } };
    }

    await db
      .insert(payments)
      .values({
        id: crypto.randomUUID(),
        userId,
        dodoPaymentId: realPaymentId,
        amountCents: amount,
        currency,
        status: 'succeeded',
        createdAt: now,
      })
      .onConflictDoNothing();

    await db
      .update(users)
      .set({
        plan: 'lifetime',
        dodoCustomerId: event.data?.customer?.customer_id ?? null,
        dodoPaymentId: realPaymentId,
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
    if (realPaymentId) {
      await db
        .update(payments)
        .set({ status: nextStatus })
        .where(eq(payments.dodoPaymentId, realPaymentId));

      // Downgrade ONLY when the refunded payment is the user's current one —
      // a delayed refund for an older payment must not clobber a later
      // valid purchase.
      if (targetUser.dodoPaymentId === realPaymentId) {
        await db
          .update(users)
          .set({ plan: 'free', updatedAt: now })
          .where(eq(users.id, userId));

        // Disable lifetime-only rule features cleanly
        await db
          .update(automationRules)
          .set({ requireFollowGate: 0, updatedAt: now })
          .where(eq(automationRules.userId, userId));

        if (!PLAN_POLICIES.free.allowGlobalRule) {
          await db
            .update(automationRules)
            .set({ isEnabled: 0, updatedAt: now })
            .where(
              and(
                eq(automationRules.userId, userId),
                eq(automationRules.targetScope, 'all_media'),
              ),
            );
        }

        // Enforce Free-tier maxIgAccounts cap: keep oldest active account, pause extras
        const activeAccounts = await db
          .select({ id: igAccounts.id })
          .from(igAccounts)
          .where(and(eq(igAccounts.userId, userId), eq(igAccounts.isActive, 1)))
          .orderBy(asc(igAccounts.createdAt));
        const maxFreeAccounts = PLAN_POLICIES.free.maxIgAccounts;
        for (const extra of activeAccounts.slice(maxFreeAccounts)) {
          await db
            .update(igAccounts)
            .set({ isActive: 0 })
            .where(
              and(eq(igAccounts.id, extra.id), ne(igAccounts.isActive, 0)),
            );
        }

        // Enforce Free-tier custom bio theme cap: revert custom colours to preset palette
        if (!PLAN_POLICIES.free.allowCustomBioTheme) {
          const pages = await db
            .select({ id: linkInBioPages.id, themeJson: linkInBioPages.themeJson })
            .from(linkInBioPages)
            .where(eq(linkInBioPages.userId, userId));
          for (const page of pages) {
            const parsed = safeJsonParse<{ preset?: string }>(
              page.themeJson,
              { preset: 'ink' },
              `dodo-downgrade:bio:${page.id}`,
            );
            const presetId: BioThemePresetId =
              parsed.preset && parsed.preset in BIO_THEME_PRESETS
                ? (parsed.preset as BioThemePresetId)
                : 'ink';
            const preset = BIO_THEME_PRESETS[presetId];
            await db
              .update(linkInBioPages)
              .set({
                themeJson: JSON.stringify({
                  preset: presetId,
                  bgColor: preset.bgColor,
                  cardColor: preset.cardColor,
                  accentColor: preset.accentColor,
                  textColor: preset.textColor,
                }),
                updatedAt: now,
              })
              .where(eq(linkInBioPages.id, page.id));
          }
        }
      }
    }
  } else {
    await markProcessed();
    return { status: 200, body: { received: true, ignored: 'unhandled_event' } };
  }

  const accounts = await db
    .select({
      igUserId: igAccounts.igUserId,
      igAppScopedId: igAccounts.igAppScopedId,
    })
    .from(igAccounts)
    .where(eq(igAccounts.userId, userId));
  for (const a of accounts) {
    await invalidateAccountCache(adapters, a.igUserId, a.igAppScopedId);
  }

  await markProcessed();
  return { status: 200, body: { received: true } };
}
