ALTER TABLE `automation_rules` ADD `scheduled_post_id` text;--> statement-breakpoint
CREATE INDEX `idx_rules_scheduled_post_id` ON `automation_rules` (`scheduled_post_id`);