import { Hono } from 'hono';
import { eq, sql } from 'drizzle-orm';
import type { HonoVariables } from '../adapters/types.js';
import { automationDeliveries, dailyAnalytics } from '../db/schema.js';

export const trackingRoutes = new Hono<{ Variables: HonoVariables }>();

function safeRedirectUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
      ? parsed.toString()
      : null;
  } catch {
    return null;
  }
}

trackingRoutes.get('/:deliveryId', async (c) => {
  const deliveryId = c.req.param('deliveryId');
  const db = c.get('db');

  const [delivery] = await db
    .select()
    .from(automationDeliveries)
    .where(eq(automationDeliveries.id, deliveryId))
    .limit(1);

  if (!delivery) {
    return c.text('Link expired or not found', 404);
  }

  const target = safeRedirectUrl(delivery.targetUrl);
  if (!target) {
    return c.text('Invalid destination link', 404);
  }

  const now = Date.now();
  if (!delivery.clickedAt) {
    await db
      .update(automationDeliveries)
      .set({
        clickedAt: now,
        ...(delivery.reminderStatus === 'pending'
          ? { reminderStatus: 'cancelled_clicked' as const }
          : {}),
      })
      .where(eq(automationDeliveries.id, delivery.id));

    const date = new Date(now).toISOString().slice(0, 10);
    await db
      .insert(dailyAnalytics)
      .values({
        date,
        userId: delivery.userId,
        igAccountId: delivery.igAccountId,
        ruleId: delivery.ruleId ?? '__dm__',
        commentsMatched: 0,
        dmsSent: 0,
        followGatePrompts: 0,
        followGatePassed: 0,
        linkClicks: 1,
      })
      .onConflictDoUpdate({
        target: [
          dailyAnalytics.date,
          dailyAnalytics.igAccountId,
          dailyAnalytics.ruleId,
        ],
        set: { linkClicks: sql`${dailyAnalytics.linkClicks} + 1` },
      });
  }

  c.header('Referrer-Policy', 'no-referrer');
  c.header('Cache-Control', 'no-store');
  return c.redirect(target, 302);
});
