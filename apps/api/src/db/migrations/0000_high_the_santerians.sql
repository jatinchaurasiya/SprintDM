CREATE TABLE `automation_rules` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`ig_account_id` text NOT NULL,
	`name` text NOT NULL,
	`trigger_type` text NOT NULL,
	`media_id` text,
	`media_thumbnail_url` text,
	`media_caption_preview` text,
	`match_type` text DEFAULT 'contains' NOT NULL,
	`keywords_json` text DEFAULT '[]' NOT NULL,
	`public_replies_json` text DEFAULT '[]' NOT NULL,
	`dm_text` text NOT NULL,
	`dm_buttons_json` text DEFAULT '[]' NOT NULL,
	`require_follow_gate` integer DEFAULT 0 NOT NULL,
	`follow_gate_prompt` text,
	`not_following_message` text,
	`is_enabled` integer DEFAULT 1 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`ig_account_id`) REFERENCES `ig_accounts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_rules_account_enabled` ON `automation_rules` (`ig_account_id`,`trigger_type`,`is_enabled`);--> statement-breakpoint
CREATE TABLE `daily_analytics` (
	`date` text NOT NULL,
	`user_id` text NOT NULL,
	`ig_account_id` text NOT NULL,
	`rule_id` text NOT NULL,
	`comments_matched` integer DEFAULT 0 NOT NULL,
	`dms_sent` integer DEFAULT 0 NOT NULL,
	`follow_gate_prompts` integer DEFAULT 0 NOT NULL,
	`follow_gate_passed` integer DEFAULT 0 NOT NULL,
	`link_clicks` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`date`, `ig_account_id`, `rule_id`)
);
--> statement-breakpoint
CREATE INDEX `idx_analytics_user_date` ON `daily_analytics` (`user_id`,`date`);--> statement-breakpoint
CREATE TABLE `ig_accounts` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`ig_user_id` text NOT NULL,
	`username` text NOT NULL,
	`profile_pic_url` text,
	`account_type` text NOT NULL,
	`access_token_encrypted` text NOT NULL,
	`token_expires_at` integer NOT NULL,
	`last_refreshed_at` integer NOT NULL,
	`is_active` integer DEFAULT 1 NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ig_accounts_ig_user_id_unique` ON `ig_accounts` (`ig_user_id`);--> statement-breakpoint
CREATE INDEX `idx_ig_accounts_user_id` ON `ig_accounts` (`user_id`);--> statement-breakpoint
CREATE TABLE `link_in_bio_links` (
	`id` text PRIMARY KEY NOT NULL,
	`page_id` text NOT NULL,
	`title` text NOT NULL,
	`url` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`clicks` integer DEFAULT 0 NOT NULL,
	`is_active` integer DEFAULT 1 NOT NULL,
	FOREIGN KEY (`page_id`) REFERENCES `link_in_bio_pages`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `link_in_bio_pages` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`ig_account_id` text NOT NULL,
	`slug` text NOT NULL,
	`display_name` text NOT NULL,
	`bio_text` text DEFAULT '' NOT NULL,
	`avatar_url` text,
	`theme_json` text DEFAULT '{}' NOT NULL,
	`total_views` integer DEFAULT 0 NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`ig_account_id`) REFERENCES `ig_accounts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `link_in_bio_pages_ig_account_id_unique` ON `link_in_bio_pages` (`ig_account_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `link_in_bio_pages_slug_unique` ON `link_in_bio_pages` (`slug`);--> statement-breakpoint
CREATE TABLE `monthly_usage` (
	`user_id` text NOT NULL,
	`month_key` text NOT NULL,
	`dms_sent` integer DEFAULT 0 NOT NULL,
	`posts_scheduled` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`user_id`, `month_key`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `payments` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`dodo_payment_id` text NOT NULL,
	`amount_cents` integer NOT NULL,
	`currency` text NOT NULL,
	`status` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `payments_dodo_payment_id_unique` ON `payments` (`dodo_payment_id`);--> statement-breakpoint
CREATE TABLE `processed_events` (
	`event_key` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_processed_created` ON `processed_events` (`created_at`);--> statement-breakpoint
CREATE TABLE `recent_activity_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`ig_account_id` text NOT NULL,
	`rule_id` text,
	`event_type` text NOT NULL,
	`commenter_username` text,
	`trigger_text` text,
	`status` text NOT NULL,
	`error_detail` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_logs_account_time` ON `recent_activity_logs` (`ig_account_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `scheduled_posts` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`ig_account_id` text NOT NULL,
	`media_type` text NOT NULL,
	`r2_keys_json` text NOT NULL,
	`caption` text DEFAULT '' NOT NULL,
	`scheduled_at` integer NOT NULL,
	`status` text DEFAULT 'scheduled' NOT NULL,
	`ig_media_id` text,
	`auto_attach_rule_id` text,
	`error_message` text,
	`retry_count` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`ig_account_id`) REFERENCES `ig_accounts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_sched_due` ON `scheduled_posts` (`status`,`scheduled_at`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text,
	`name` text,
	`plan` text DEFAULT 'free' NOT NULL,
	`dodo_customer_id` text,
	`dodo_payment_id` text,
	`upgraded_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);