ALTER TABLE `ig_accounts` ADD `token_mode` text DEFAULT 'instagram' NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `token_version` integer DEFAULT 0 NOT NULL;