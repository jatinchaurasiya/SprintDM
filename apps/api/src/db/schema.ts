import {
  sqliteTable,
  text,
  integer,
  index,
  uniqueIndex,
  primaryKey,
} from 'drizzle-orm/sqlite-core';

export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  email: text('email').unique(),
  emailVerifiedAt: integer('email_verified_at'),
  name: text('name'),
  passwordHash: text('password_hash'),
  googleId: text('google_id').unique(),
  authProvider: text('auth_provider', {
    enum: ['instagram', 'email', 'google'],
  })
    .notNull()
    .default('instagram'),
  plan: text('plan', { enum: ['free', 'lifetime'] }).notNull().default('free'),
  dodoCustomerId: text('dodo_customer_id'),
  dodoPaymentId: text('dodo_payment_id'),
  upgradedAt: integer('upgraded_at'),
  tokenVersion: integer('token_version').notNull().default(0),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
});

export const igAccounts = sqliteTable(
  'ig_accounts',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    igUserId: text('ig_user_id').notNull().unique(),
    igAppScopedId: text('ig_app_scoped_id'),
    username: text('username').notNull(),
    profilePicUrl: text('profile_pic_url'),
    accountType: text('account_type', { enum: ['CREATOR', 'BUSINESS'] }).notNull(),
    accessTokenEncrypted: text('access_token_encrypted').notNull(),
    tokenMode: text('token_mode', { enum: ['instagram', 'unified'] })
      .notNull()
      .default('instagram'),
    tokenExpiresAt: integer('token_expires_at').notNull(),
    lastRefreshedAt: integer('last_refreshed_at').notNull(),
    isActive: integer('is_active').notNull().default(1),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [
    index('idx_ig_accounts_user_id').on(table.userId),
    index('idx_ig_accounts_app_scoped_id').on(table.igAppScopedId),
  ],
);

export const automationRules = sqliteTable(
  'automation_rules',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    igAccountId: text('ig_account_id')
      .notNull()
      .references(() => igAccounts.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    triggerType: text('trigger_type', {
      enum: ['comment', 'story_reply', 'dm_keyword'],
    }).notNull(),
    targetScope: text('target_scope', {
      enum: ['specific_media', 'next_media', 'all_media'],
    })
      .notNull()
      .default('specific_media'),
    includeStories: integer('include_stories').notNull().default(0),
    mediaId: text('media_id'),
    scheduledPostId: text('scheduled_post_id'),
    mediaThumbnailUrl: text('media_thumbnail_url'),
    mediaCaptionPreview: text('media_caption_preview'),
    matchType: text('match_type', { enum: ['exact', 'contains', 'any'] })
      .notNull()
      .default('contains'),
    keywordsJson: text('keywords_json').notNull().default('[]'),
    publicRepliesJson: text('public_replies_json').notNull().default('[]'),
    templateId: text('template_id'),
    dmText: text('dm_text').notNull(),
    dmButtonsJson: text('dm_buttons_json').notNull().default('[]'),
    captureEmail: integer('capture_email').notNull().default(0),
    emailPrompt: text('email_prompt'),
    requireFollowGate: integer('require_follow_gate').notNull().default(0),
    followGatePrompt: text('follow_gate_prompt'),
    notFollowingMessage: text('not_following_message'),
    reminderEnabled: integer('reminder_enabled').notNull().default(0),
    reminderDelayMinutes: integer('reminder_delay_minutes').notNull().default(30),
    reminderText: text('reminder_text'),
    isEnabled: integer('is_enabled').notNull().default(1),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (table) => [
    index('idx_rules_account_enabled').on(
      table.igAccountId,
      table.triggerType,
      table.isEnabled,
    ),
    index('idx_rules_scheduled_post_id').on(table.scheduledPostId),
  ],
);

export const scheduledPosts = sqliteTable(
  'scheduled_posts',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    igAccountId: text('ig_account_id')
      .notNull()
      .references(() => igAccounts.id, { onDelete: 'cascade' }),
    mediaType: text('media_type', { enum: ['IMAGE', 'REELS', 'CAROUSEL'] }).notNull(),
    r2KeysJson: text('r2_keys_json').notNull(),
    caption: text('caption').notNull().default(''),
    scheduledAt: integer('scheduled_at').notNull(),
    status: text('status', {
      enum: ['draft', 'scheduled', 'publishing', 'published', 'failed'],
    })
      .notNull()
      .default('scheduled'),
    igMediaId: text('ig_media_id'),
    metaCreationId: text('meta_creation_id'),
    metaChildIdsJson: text('meta_child_ids_json'),
    containerCreatedAt: integer('container_created_at'),
    updatedAt: integer('updated_at').notNull().default(0),
    autoAttachRuleId: text('auto_attach_rule_id'),
    errorMessage: text('error_message'),
    retryCount: integer('retry_count').notNull().default(0),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [index('idx_sched_due').on(table.status, table.scheduledAt)],
);

export const linkInBioPages = sqliteTable(
  'link_in_bio_pages',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    igAccountId: text('ig_account_id')
      .notNull()
      .unique()
      .references(() => igAccounts.id, { onDelete: 'cascade' }),
    slug: text('slug').notNull().unique(),
    displayName: text('display_name').notNull(),
    bioText: text('bio_text').notNull().default(''),
    avatarUrl: text('avatar_url'),
    themeJson: text('theme_json').notNull().default('{}'),
    socialsJson: text('socials_json').notNull().default('[]'),
    totalViews: integer('total_views').notNull().default(0),
    isIndexable: integer('is_indexable').notNull().default(0),
    updatedAt: integer('updated_at').notNull(),
  },
  (table) => [index('idx_bio_indexable').on(table.isIndexable, table.updatedAt)],
);

export const linkInBioLinks = sqliteTable('link_in_bio_links', {
  id: text('id').primaryKey(),
  pageId: text('page_id')
    .notNull()
    .references(() => linkInBioPages.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  url: text('url').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  clicks: integer('clicks').notNull().default(0),
  isActive: integer('is_active').notNull().default(1),
});

export const monthlyUsage = sqliteTable(
  'monthly_usage',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    monthKey: text('month_key').notNull(),
    dmsSent: integer('dms_sent').notNull().default(0),
    postsScheduled: integer('posts_scheduled').notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.userId, table.monthKey] })],
);

export const dailyAnalytics = sqliteTable(
  'daily_analytics',
  {
    date: text('date').notNull(),
    userId: text('user_id').notNull(),
    igAccountId: text('ig_account_id').notNull(),
    ruleId: text('rule_id').notNull(),
    commentsMatched: integer('comments_matched').notNull().default(0),
    dmsSent: integer('dms_sent').notNull().default(0),
    followGatePrompts: integer('follow_gate_prompts').notNull().default(0),
    followGatePassed: integer('follow_gate_passed').notNull().default(0),
    linkClicks: integer('link_clicks').notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.date, table.igAccountId, table.ruleId] }),
    index('idx_analytics_user_date').on(table.userId, table.date),
  ],
);

export const recentActivityLogs = sqliteTable(
  'recent_activity_logs',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    igAccountId: text('ig_account_id').notNull(),
    ruleId: text('rule_id'),
    eventType: text('event_type', {
      enum: [
        'comment_dm',
        'story_dm',
        'dm_keyword',
        'follow_gate_pass',
        'follow_gate_fail',
        'lead_email',
        'reminder_dm',
        'error',
      ],
    }).notNull(),
    commenterUsername: text('commenter_username'),
    triggerText: text('trigger_text'),
    status: text('status', {
      enum: ['sent', 'waiting_follow', 'waiting_email', 'skipped_quota', 'failed'],
    }).notNull(),
    errorDetail: text('error_detail'),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [
    index('idx_logs_account_time').on(table.igAccountId, table.createdAt),
  ],
);

export const processedEvents = sqliteTable(
  'processed_events',
  {
    eventKey: text('event_key').primaryKey(),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [index('idx_processed_created').on(table.createdAt)],
);

export const webhookEvents = sqliteTable(
  'webhook_events',
  {
    id: text('id').primaryKey(),
    igUserId: text('ig_user_id'),
    eventKind: text('event_kind').notNull(),
    outcome: text('outcome').notNull(),
    detail: text('detail'),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [
    index('idx_webhook_events_ig_time').on(table.igUserId, table.createdAt),
    index('idx_webhook_events_time').on(table.createdAt),
  ],
);

export const payments = sqliteTable('payments', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  dodoPaymentId: text('dodo_payment_id').notNull().unique(),
  amountCents: integer('amount_cents').notNull(),
  currency: text('currency').notNull(),
  status: text('status', { enum: ['succeeded', 'refunded', 'disputed'] }).notNull(),
  createdAt: integer('created_at').notNull(),
});

export const rateCounters = sqliteTable('rate_counters', {
  key: text('key').primaryKey(),
  count: integer('count').notNull().default(0),
  windowStart: integer('window_start').notNull(),
});

export const authAttempts = sqliteTable(
  'auth_attempts',
  {
    id: text('id').primaryKey(),
    email: text('email').notNull().default(''),
    ipHash: text('ip_hash').notNull().default(''),
    success: integer('success').notNull().default(0),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [
    index('idx_auth_attempts_ip_time').on(table.ipHash, table.createdAt),
    index('idx_auth_attempts_email_time').on(table.email, table.createdAt),
  ],
);

export const emailCaptureSessions = sqliteTable(
  'email_capture_sessions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    igAccountId: text('ig_account_id')
      .notNull()
      .references(() => igAccounts.id, { onDelete: 'cascade' }),
    ruleId: text('rule_id')
      .notNull()
      .references(() => automationRules.id, { onDelete: 'cascade' }),
    senderIgsid: text('sender_igsid').notNull(),
    commenterUsername: text('commenter_username'),
    status: text('status', { enum: ['waiting', 'completed'] })
      .notNull()
      .default('waiting'),
    attempts: integer('attempts').notNull().default(0),
    expiresAt: integer('expires_at').notNull(),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (table) => [index('idx_email_sessions_exp').on(table.status, table.expiresAt)],
);

export const capturedLeads = sqliteTable(
  'captured_leads',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    igAccountId: text('ig_account_id')
      .notNull()
      .references(() => igAccounts.id, { onDelete: 'cascade' }),
    ruleId: text('rule_id').references(() => automationRules.id, {
      onDelete: 'set null',
    }),
    senderIgsid: text('sender_igsid').notNull(),
    username: text('username'),
    email: text('email').notNull(),
    sourceText: text('source_text'),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [
    uniqueIndex('idx_leads_acct_rule_email').on(
      table.igAccountId,
      table.ruleId,
      table.email,
    ),
    index('idx_leads_account_time').on(table.igAccountId, table.createdAt),
  ],
);

export const automationDeliveries = sqliteTable(
  'automation_deliveries',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    igAccountId: text('ig_account_id')
      .notNull()
      .references(() => igAccounts.id, { onDelete: 'cascade' }),
    igUserId: text('ig_user_id').notNull(),
    ruleId: text('rule_id').references(() => automationRules.id, {
      onDelete: 'set null',
    }),
    recipientIgsid: text('recipient_igsid'),
    commenterUsername: text('commenter_username'),
    targetUrl: text('target_url').notNull(),
    reminderEnabled: integer('reminder_enabled').notNull().default(0),
    reminderText: text('reminder_text'),
    reminderDueAt: integer('reminder_due_at'),
    clickedAt: integer('clicked_at'),
    reminderSentAt: integer('reminder_sent_at'),
    reminderStatus: text('reminder_status', {
      enum: [
        'none',
        'sending',
        'pending',
        'sent',
        'cancelled_clicked',
        'skipped_window',
        'failed',
      ],
    })
      .notNull()
      .default('none'),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [
    index('idx_deliveries_due').on(table.reminderStatus, table.reminderDueAt),
    index('idx_deliveries_acct_time').on(table.igAccountId, table.createdAt),
    index('idx_deliveries_created').on(table.createdAt),
  ],
);

export const dataDeletionRequests = sqliteTable(
  'data_deletion_requests',
  {
    code: text('code').primaryKey(),
    status: text('status', { enum: ['pending', 'completed'] })
      .notNull()
      .default('completed'),
    accountsDeleted: integer('accounts_deleted').notNull().default(0),
    createdAt: integer('created_at').notNull(),
    completedAt: integer('completed_at'),
  },
  (table) => [index('idx_deletion_created').on(table.createdAt)],
);

export const jobQueue = sqliteTable(
  'job_queue',
  {
    id: text('id').primaryKey(),
    type: text('type', {
      enum: [
        'PROCESS_COMMENT',
        'PROCESS_POSTBACK',
        'PROCESS_STORY_EVENT',
        'PROCESS_DM_KEYWORD',
      ],
    }).notNull(),
    payloadJson: text('payload_json').notNull(),
    status: text('status', {
      enum: ['pending', 'processing', 'completed', 'failed'],
    })
      .notNull()
      .default('pending'),
    attempts: integer('attempts').notNull().default(0),
    maxAttempts: integer('max_attempts').notNull().default(4),
    runAt: integer('run_at').notNull(),
    lastError: text('last_error'),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (table) => [index('idx_job_queue_due').on(table.status, table.runAt)],
);

export const pendingUploads = sqliteTable(
  'pending_uploads',
  {
    r2Key: text('r2_key').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    contentType: text('content_type').notNull(),
    fileSizeBytes: integer('file_size_bytes').notNull(),
    attachedAt: integer('attached_at'),
    expiresAt: integer('expires_at').notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [index('idx_pending_uploads_exp').on(table.attachedAt, table.expiresAt)],
);
