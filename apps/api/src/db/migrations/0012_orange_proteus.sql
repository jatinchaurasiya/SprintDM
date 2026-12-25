CREATE TABLE `data_deletion_requests` (
	`code` text PRIMARY KEY NOT NULL,
	`status` text DEFAULT 'completed' NOT NULL,
	`accounts_deleted` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`completed_at` integer
);
--> statement-breakpoint
CREATE INDEX `idx_deletion_created` ON `data_deletion_requests` (`created_at`);--> statement-breakpoint
ALTER TABLE `link_in_bio_pages` ADD `is_indexable` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX `idx_bio_indexable` ON `link_in_bio_pages` (`is_indexable`,`updated_at`);--> statement-breakpoint
CREATE INDEX `idx_deliveries_acct_time` ON `automation_deliveries` (`ig_account_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_deliveries_created` ON `automation_deliveries` (`created_at`);--> statement-breakpoint
UPDATE `link_in_bio_pages` SET `is_indexable` = 1 WHERE TRIM(`bio_text`) != '' OR (`socials_json` != '[]' AND `socials_json` != '') OR EXISTS (SELECT 1 FROM `link_in_bio_links` WHERE `link_in_bio_links`.`page_id` = `link_in_bio_pages`.`id` AND `link_in_bio_links`.`is_active` = 1);