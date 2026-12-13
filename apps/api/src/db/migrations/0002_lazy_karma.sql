CREATE TABLE `auth_attempts` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text DEFAULT '' NOT NULL,
	`ip_hash` text DEFAULT '' NOT NULL,
	`success` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_auth_attempts_ip_time` ON `auth_attempts` (`ip_hash`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_auth_attempts_email_time` ON `auth_attempts` (`email`,`created_at`);--> statement-breakpoint
CREATE TABLE `rate_counters` (
	`key` text PRIMARY KEY NOT NULL,
	`count` integer DEFAULT 0 NOT NULL,
	`window_start` integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE `scheduled_posts` ADD `meta_creation_id` text;--> statement-breakpoint
ALTER TABLE `scheduled_posts` ADD `updated_at` integer DEFAULT 0 NOT NULL;