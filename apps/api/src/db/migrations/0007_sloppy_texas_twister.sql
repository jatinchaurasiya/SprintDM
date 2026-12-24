CREATE TABLE `webhook_events` (
	`id` text PRIMARY KEY NOT NULL,
	`ig_user_id` text,
	`event_kind` text NOT NULL,
	`outcome` text NOT NULL,
	`detail` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_webhook_events_ig_time` ON `webhook_events` (`ig_user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_webhook_events_time` ON `webhook_events` (`created_at`);--> statement-breakpoint
ALTER TABLE `ig_accounts` ADD `ig_app_scoped_id` text;--> statement-breakpoint
CREATE INDEX `idx_ig_accounts_app_scoped_id` ON `ig_accounts` (`ig_app_scoped_id`);