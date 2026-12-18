ALTER TABLE `automation_rules` ADD `target_scope` text DEFAULT 'specific_media' NOT NULL;--> statement-breakpoint
ALTER TABLE `automation_rules` ADD `include_stories` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
UPDATE `automation_rules` SET `target_scope` = 'all_media' WHERE `trigger_type` = 'comment' AND `media_id` IS NULL;