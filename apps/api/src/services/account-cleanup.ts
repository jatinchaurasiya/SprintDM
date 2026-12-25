import { and, eq, inArray, or } from 'drizzle-orm';
import type { AppConfig, RuntimeAdapters } from '../adapters/types.js';
import type { AppDb } from '../db/index.js';
import {
  authAttempts,
  automationDeliveries,
  automationRules,
  capturedLeads,
  dailyAnalytics,
  emailCaptureSessions,
  igAccounts,
  linkInBioLinks,
  linkInBioPages,
  monthlyUsage,
  payments,
  recentActivityLogs,
  scheduledPosts,
  users,
  webhookEvents,
} from '../db/schema.js';
import { decryptSecret } from '../lib/crypto.js';
import { safeJsonParse } from '../lib/db-errors.js';
import { deleteR2Objects } from '../lib/r2.js';
import { invalidateAccountCache } from './automation.js';
import { resolveGraphBaseUrl, unsubscribeApp } from './meta-graph.js';

export interface IgAccountTarget {
  id: string;
  userId: string;
  igUserId: string;
  igAppScopedId?: string | null;
  accessTokenEncrypted: string;
  tokenMode: 'instagram' | 'unified';
}

/**
 * Cleanly remove one Instagram account and all data scoped to it:
 * R2 scheduled media, Meta webhook subscription (best-effort), bio links/page,
 * automation rules, scheduled posts, daily analytics, activity logs, and cache.
 * When `purgeOrphanedIgUsers` is true (Meta data-deletion / deauthorize),
 * Instagram-only user records with no remaining accounts are also deleted.
 */
export async function deleteInstagramAccountData(
  db: AppDb,
  config: AppConfig,
  adapters: RuntimeAdapters,
  account: IgAccountTarget,
  opts: {
    purgeOrphanedIgUsers?: boolean;
    unsubscribeMeta?: boolean;
    blockIfPublishing?: boolean;
  } = {},
): Promise<void> {
  if (opts.blockIfPublishing) {
    const [activePublish] = await db
      .select({ id: scheduledPosts.id })
      .from(scheduledPosts)
      .where(
        and(
          eq(scheduledPosts.igAccountId, account.id),
          eq(scheduledPosts.status, 'publishing'),
        ),
      )
      .limit(1);
    if (activePublish) {
      throw new Error(
        'A post is currently publishing on this account. Please try again in a minute.',
      );
    }
  }

  // 1. Collect R2 scheduled media keys FIRST, but delete them ONLY AFTER DB
  //    deletion succeeds so a transient DB failure never permanently wipes media.
  const postRows = await db
    .select({ r2KeysJson: scheduledPosts.r2KeysJson })
    .from(scheduledPosts)
    .where(eq(scheduledPosts.igAccountId, account.id));
  const r2Keys = postRows.flatMap((row) => {
    const parsed = safeJsonParse<unknown>(
      row.r2KeysJson,
      [],
      `scheduled_posts:${account.id}`,
    );
    return Array.isArray(parsed)
      ? parsed.filter((k): k is string => typeof k === 'string')
      : [];
  });

  // 2. Best-effort Meta webhook unsubscribe
  if (opts.unsubscribeMeta) {
    try {
      const token = await decryptSecret(
        account.accessTokenEncrypted,
        config.tokenEncryptionKey,
      );
      await unsubscribeApp(
        account.igUserId,
        token,
        config.metaGraphVersion,
        resolveGraphBaseUrl(config, account.tokenMode),
      );
    } catch {
      // Token may already be expired/revoked; never block disconnect/deletion.
    }
  }

  // 3. Explicitly delete child rows (do not rely solely on SQLite FK pragma)
  const bioPages = await db
    .select({ id: linkInBioPages.id })
    .from(linkInBioPages)
    .where(eq(linkInBioPages.igAccountId, account.id));
  const pageIds = bioPages.map((p) => p.id);
  if (pageIds.length > 0) {
    await db
      .delete(linkInBioLinks)
      .where(inArray(linkInBioLinks.pageId, pageIds));
  }
  await db
    .delete(linkInBioPages)
    .where(eq(linkInBioPages.igAccountId, account.id));
  await db
    .delete(emailCaptureSessions)
    .where(eq(emailCaptureSessions.igAccountId, account.id));
  await db
    .delete(capturedLeads)
    .where(eq(capturedLeads.igAccountId, account.id));
  await db
    .delete(automationDeliveries)
    .where(eq(automationDeliveries.igAccountId, account.id));
  await db
    .delete(automationRules)
    .where(eq(automationRules.igAccountId, account.id));
  await db
    .delete(scheduledPosts)
    .where(eq(scheduledPosts.igAccountId, account.id));
  await db
    .delete(dailyAnalytics)
    .where(eq(dailyAnalytics.igAccountId, account.id));
  await db
    .delete(recentActivityLogs)
    .where(eq(recentActivityLogs.igAccountId, account.id));
  await db
    .delete(webhookEvents)
    .where(
      or(
        eq(webhookEvents.igUserId, account.igUserId),
        ...(account.igAppScopedId
          ? [eq(webhookEvents.igUserId, account.igAppScopedId)]
          : []),
      ),
    );
  await db.delete(igAccounts).where(eq(igAccounts.id, account.id));

  if (r2Keys.length > 0) {
    await deleteR2Objects(config, r2Keys).catch((err) => {
      console.error(
        `[cleanup] Failed to delete ${r2Keys.length} R2 objects for removed account ${account.id}:`,
        err,
      );
    });
  }

  await invalidateAccountCache(adapters, account.igUserId, account.igAppScopedId);

  // 4. For Meta data-deletion/deauthorize, remove Instagram-only users who have
  //    no remaining IG accounts and no email/Google login credentials.
  if (opts.purgeOrphanedIgUsers) {
    const remainingAccounts = await db
      .select({ id: igAccounts.id })
      .from(igAccounts)
      .where(eq(igAccounts.userId, account.userId))
      .limit(1);
    if (remainingAccounts.length === 0) {
      const [user] = await db
        .select({
          id: users.id,
          email: users.email,
          googleId: users.googleId,
          authProvider: users.authProvider,
        })
        .from(users)
        .where(eq(users.id, account.userId))
        .limit(1);
      if (
        user &&
        user.authProvider === 'instagram' &&
        !user.email &&
        !user.googleId
      ) {
        await db.delete(monthlyUsage).where(eq(monthlyUsage.userId, user.id));
        await db.delete(payments).where(eq(payments.userId, user.id));
        await db.delete(dailyAnalytics).where(eq(dailyAnalytics.userId, user.id));
        await db
          .delete(recentActivityLogs)
          .where(eq(recentActivityLogs.userId, user.id));
        await db.delete(users).where(eq(users.id, user.id));
      }
    }
  }
}

/**
 * Permanently delete an entire SprintDM workspace/user and all associated
 * Instagram accounts, R2 media, rules, scheduled posts, Link-in-Bio pages,
 * captured leads, analytics, billing records, and auth attempt logs.
 */
export async function deleteEntireUserAccount(
  db: AppDb,
  config: AppConfig,
  adapters: RuntimeAdapters,
  userId: string,
): Promise<boolean> {
  const [user] = await db
    .select({ id: users.id, email: users.email })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!user) return false;

  const accounts = await db
    .select({
      id: igAccounts.id,
      userId: igAccounts.userId,
      igUserId: igAccounts.igUserId,
      igAppScopedId: igAccounts.igAppScopedId,
      accessTokenEncrypted: igAccounts.accessTokenEncrypted,
      tokenMode: igAccounts.tokenMode,
    })
    .from(igAccounts)
    .where(eq(igAccounts.userId, userId));

  for (const acct of accounts) {
    await deleteInstagramAccountData(db, config, adapters, acct, {
      unsubscribeMeta: true,
      purgeOrphanedIgUsers: false,
    });
  }

  // Explicitly clear user-scoped rows before deleting user record
  await db.delete(emailCaptureSessions).where(eq(emailCaptureSessions.userId, userId));
  await db.delete(capturedLeads).where(eq(capturedLeads.userId, userId));
  await db.delete(automationDeliveries).where(eq(automationDeliveries.userId, userId));
  await db.delete(automationRules).where(eq(automationRules.userId, userId));
  await db.delete(scheduledPosts).where(eq(scheduledPosts.userId, userId));
  await db.delete(dailyAnalytics).where(eq(dailyAnalytics.userId, userId));
  await db.delete(recentActivityLogs).where(eq(recentActivityLogs.userId, userId));
  await db.delete(monthlyUsage).where(eq(monthlyUsage.userId, userId));
  await db.delete(payments).where(eq(payments.userId, userId));
  if (user.email) {
    await db.delete(authAttempts).where(eq(authAttempts.email, user.email));
  }
  await db.delete(users).where(eq(users.id, userId));
  return true;
}
