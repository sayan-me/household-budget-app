CREATE TABLE `household_items` (
	`id` text PRIMARY KEY NOT NULL,
	`type` text NOT NULL,
	`author_id` text NOT NULL,
	`updated_at` text NOT NULL,
	`shared_at` text,
	`deleted` integer DEFAULT false NOT NULL,
	`data_json` text NOT NULL
);
--> statement-breakpoint
ALTER TABLE `merchant_rules` ADD `fund_key` text;--> statement-breakpoint
ALTER TABLE `transactions` ADD `fund_key` text;