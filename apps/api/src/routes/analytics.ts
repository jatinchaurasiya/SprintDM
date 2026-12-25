import { Hono } from 'hono';
import { eq, and, gte, desc, asc, sql } from 'drizzle-orm';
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
  const requestedLimit = Number(c.req.query('limit') ?? '100');
  const requestedOffset = Number(c.req.query('offset') ?? '0');
  const limit = Math.min(Math.max(1, Math.floor(requestedLimit || 100)), 500);
  const offset = Math.max(0, Math.floor(requestedOffset || 0));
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

  const analyticsFilter = igAccountId
    ? and(
        eq(dailyAnalytics.userId, userId),
        eq(dailyAnalytics.igAccountId, igAccountId),
        gte(dailyAnalytics.date, sinceDate),
      )
    : and(
        eq(dailyAnalytics.userId, userId),
        gte(dailyAnalytics.date, sinceDate),
      );

  const [totalsRows, dailySeries, dailyRows, countRows, logs] = await Promise.all([
    db
      .select({
        commentsMatched: sql<number>`COALESCE(SUM(${dailyAnalytics.commentsMatched}), 0)`,
        dmsSent: sql<number>`COALESCE(SUM(${dailyAnalytics.dmsSent}), 0)`,
        followGatePrompts: sql<number>`COALESCE(SUM(${dailyAnalytics.followGatePrompts}), 0)`,
        followGatePassed: sql<number>`COALESCE(SUM(${dailyAnalytics.followGatePassed}), 0)`,
        linkClicks: sql<number>`COALESCE(SUM(${dailyAnalytics.linkClicks}), 0)`,
      })
      .from(dailyAnalytics)
      .where(analyticsFilter),
    db
      .select({
        date: dailyAnalytics.date,
        commentsMatched: sql<number>`COALESCE(SUM(${dailyAnalytics.commentsMatched}), 0)`,
        dmsSent: sql<number>`COALESCE(SUM(${dailyAnalytics.dmsSent}), 0)`,
        followGatePrompts: sql<number>`COALESCE(SUM(${dailyAnalytics.followGatePrompts}), 0)`,
        followGatePassed: sql<number>`COALESCE(SUM(${dailyAnalytics.followGatePassed}), 0)`,
        linkClicks: sql<number>`COALESCE(SUM(${dailyAnalytics.linkClicks}), 0)`,
      })
      .from(dailyAnalytics)
      .where(analyticsFilter)
      .groupBy(dailyAnalytics.date)
      .orderBy(asc(dailyAnalytics.date)),
    db
      .select()
      .from(dailyAnalytics)
      .where(analyticsFilter)
      .orderBy(desc(dailyAnalytics.date), asc(dailyAnalytics.ruleId))
      .limit(limit)
      .offset(offset),
    db
      .select({ count: sql<number>`COUNT(*)` })
      .from(dailyAnalytics)
      .where(analyticsFilter),
    igAccountId
      ? db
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
      : db
          .select()
          .from(recentActivityLogs)
          .where(eq(recentActivityLogs.userId, userId))
          .orderBy(desc(recentActivityLogs.createdAt))
          .limit(50),
  ]);

  const rawTotals = totalsRows[0];
  const totalRows = Number(countRows[0]?.count ?? 0);

  return c.json({
    days,
    maxDays,
    totals: {
      commentsMatched: Number(rawTotals?.commentsMatched ?? 0),
      dmsSent: Number(rawTotals?.dmsSent ?? 0),
      followGatePrompts: Number(rawTotals?.followGatePrompts ?? 0),
      followGatePassed: Number(rawTotals?.followGatePassed ?? 0),
      linkClicks: Number(rawTotals?.linkClicks ?? 0),
    },
    dailySeries: dailySeries.map((r) => ({
      date: r.date,
      commentsMatched: Number(r.commentsMatched),
      dmsSent: Number(r.dmsSent),
      followGatePrompts: Number(r.followGatePrompts),
      followGatePassed: Number(r.followGatePassed),
      linkClicks: Number(r.linkClicks),
    })),
    daily: dailyRows,
    pagination: {
      limit,
      offset,
      totalRows,
      hasMore: offset + dailyRows.length < totalRows,
    },
    recentLogs: logs,
  });
});
