CREATE TABLE `automation_deliveries` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`ig_account_id` text NOT NULL,
	`ig_user_id` text NOT NULL,
	`rule_id` text,
	`recipient_igsid` text,
	`commenter_username` text,
	`target_url` text NOT NULL,
	`reminder_enabled` integer DEFAULT 0 NOT NULL,
	`reminder_text` text,
	`reminder_due_at` integer,
	`clicked_at` integer,
	`reminder_sent_at` integer,
	`reminder_status` text DEFAULT 'none' NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`ig_account_id`) REFERENCES `ig_accounts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`rule_id`) REFERENCES `automation_rules`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `idx_deliveries_due` ON `automation_deliveries` (`reminder_status`,`reminder_due_at`);--> statement-breakpoint
CREATE TABLE `captured_leads` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`ig_account_id` text NOT NULL,
	`rule_id` text,
	`sender_igsid` text NOT NULL,
	`username` text,
	`email` text NOT NULL,
	`source_text` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`ig_account_id`) REFERENCES `ig_accounts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`rule_id`) REFERENCES `automation_rules`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_leads_acct_rule_email` ON `captured_leads` (`ig_account_id`,`rule_id`,`email`);--> statement-breakpoint
CREATE INDEX `idx_leads_account_time` ON `captured_leads` (`ig_account_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `email_capture_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`ig_account_id` text NOT NULL,
	`rule_id` text NOT NULL,
	`sender_igsid` text NOT NULL,
	`commenter_username` text,
	`status` text DEFAULT 'waiting' NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`ig_account_id`) REFERENCES `ig_accounts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`rule_id`) REFERENCES `automation_rules`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_email_sessions_exp` ON `email_capture_sessions` (`status`,`expires_at`);--> statement-breakpoint
ALTER TABLE `automation_rules` ADD `template_id` text;--> statement-breakpoint
ALTER TABLE `automation_rules` ADD `capture_email` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `automation_rules` ADD `email_prompt` text;--> statement-breakpoint
ALTER TABLE `automation_rules` ADD `reminder_enabled` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `automation_rules` ADD `reminder_delay_minutes` integer DEFAULT 30 NOT NULL;--> statement-breakpoint
ALTER TABLE `automation_rules` ADD `reminder_text` text;