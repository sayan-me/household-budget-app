CREATE TABLE `shared_cache` (
	`id` text PRIMARY KEY NOT NULL,
	`type` text NOT NULL,
	`author_id` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted` integer DEFAULT false NOT NULL,
	`data_json` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sync_meta` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
ALTER TABLE `loans` ADD `updated_at` text;--> statement-breakpoint
ALTER TABLE `loans` ADD `shared_at` text;--> statement-breakpoint
ALTER TABLE `transactions` ADD `updated_at` text;--> statement-breakpoint
ALTER TABLE `transactions` ADD `shared_at` text;