import { Hono } from 'hono';
import { eq, and, gte, desc } from 'drizzle-orm';
import { PLAN_POLICIES } from '@sprintdm/shared';
import type { HonoVariables } from '../adapters/types.js';
import {
  users,
  dailyAnalytics,
  recentActivityLogs,
} from '../db/schema.js';
import { requireAuth } from '../lib/session.js';

export const analyticsRoutes = new Hono<{ Variables: HonoVariables }>();

analyticsRoutes.use('*', requireAuth);

analyticsRoutes.get('/', async (c) => {
  const userId = c.get('userId')!;
  const igAccountId = c.req.query('igAccountId');
  const requestedDays = Number(c.req.query('days') ?? '7');
  const db = c.get('db');

  const [user] = await db
    .select({ plan: users.plan })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  const maxDays = PLAN_POLICIES[user?.plan ?? 'free'].analyticsMaxDays;
  const days = Math.min(Math.max(1, requestedDays || 7), maxDays);

  const sinceDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  const dailyRows = igAccountId
    ? await db
        .select()
        .from(dailyAnalytics)
        .where(
          and(
            eq(dailyAnalytics.userId, userId),
            eq(dailyAnalytics.igAccountId, igAccountId),
            gte(dailyAnalytics.date, sinceDate),
          ),
        )
    : await db
        .select()
        .from(dailyAnalytics)
        .where(
          and(
            eq(dailyAnalytics.userId, userId),
            gte(dailyAnalytics.date, sinceDate),
          ),
        );

  const totals = dailyRows.reduce(
    (acc, row) => {
      acc.commentsMatched += row.commentsMatched;
      acc.dmsSent += row.dmsSent;
      acc.followGatePrompts += row.followGatePrompts;
      acc.followGatePassed += row.followGatePassed;
      acc.linkClicks += row.linkClicks;
      return acc;
    },
    {
      commentsMatched: 0,
      dmsSent: 0,
      followGatePrompts: 0,
      followGatePassed: 0,
      linkClicks: 0,
    },
  );

  const logs = igAccountId
    ? await db
        .select()
        .from(recentActivityLogs)
        .where(
          and(
            eq(recentActivityLogs.userId, userId),
            eq(recentActivityLogs.igAccountId, igAccountId),
          ),
        )
        .orderBy(desc(recentActivityLogs.createdAt))
        .limit(50)
    : await db
        .select()
        .from(recentActivityLogs)
        .where(eq(recentActivityLogs.userId, userId))
        .orderBy(desc(recentActivityLogs.createdAt))
        .limit(50);

  return c.json({
    days,
    maxDays,
    totals,
    daily: dailyRows,
    recentLogs: logs,
  });
});
