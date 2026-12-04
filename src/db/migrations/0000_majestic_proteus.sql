CREATE TABLE `accounts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`owner` text NOT NULL,
	`name` text NOT NULL,
	`bank_id` text NOT NULL,
	`type` text NOT NULL,
	`is_emi_account` integer DEFAULT false NOT NULL,
	`column_mapping_json` text DEFAULT '{}' NOT NULL
);
--> statement-breakpoint
CREATE TABLE `categories` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `categories_name_unique` ON `categories` (`name`);--> statement-breakpoint
CREATE TABLE `loans` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`lender` text,
	`emi_amount_paise` integer NOT NULL,
	`scope` text NOT NULL,
	`end_date` text
);
--> statement-breakpoint
CREATE TABLE `merchant_rules` (
	`merchant_key` text PRIMARY KEY NOT NULL,
	`scope` text NOT NULL,
	`category_id` integer,
	`fund_id` integer,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `transactions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`account_id` integer NOT NULL,
	`date` text NOT NULL,
	`amount_paise` integer NOT NULL,
	`direction` text NOT NULL,
	`description` text NOT NULL,
	`merchant_key` text,
	`kind` text NOT NULL,
	`scope` text,
	`category_id` integer,
	`fund_id` integer,
	`loan_id` integer,
	`linked_txn_id` integer,
	`dedupe_hash` text NOT NULL,
	`reviewed_at` text,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`loan_id`) REFERENCES `loans`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `transactions_dedupe_hash_unique` ON `transactions` (`dedupe_hash`);