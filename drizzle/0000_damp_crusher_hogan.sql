CREATE TABLE `accelerators` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`code` text,
	`tier` text DEFAULT 'other' NOT NULL,
	`contact_email` text,
	`portfolio_url` text,
	`notes` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `accelerators_code_unique` ON `accelerators` (`code`);--> statement-breakpoint
CREATE TABLE `applications` (
	`id` text PRIMARY KEY NOT NULL,
	`company_name` text NOT NULL,
	`website` text NOT NULL,
	`founded_year` integer NOT NULL,
	`country` text,
	`city` text,
	`address` text,
	`contact_name` text NOT NULL,
	`contact_email` text NOT NULL,
	`account_email` text,
	`linkedin_url` text,
	`funding_source` text,
	`funding_amount` text,
	`investors` text,
	`accelerator_id` text,
	`accelerator_other` text,
	`accelerator_batch` text,
	`referred_by` text,
	`promo_code` text,
	`cloudflare_account_id` text,
	`cloudflare_zone_id` text,
	`cloudflare_account_email` text,
	`status` text DEFAULT 'pending' NOT NULL,
	`credit_tier` integer,
	`recommended_tier` integer,
	`credits_allocated` integer DEFAULT 0 NOT NULL,
	`verification_status` text DEFAULT 'pending' NOT NULL,
	`verification_result` text,
	`verification_summary` text,
	`verified_at` text,
	`agent_session_id` text,
	`notes` text,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`accelerator_id`) REFERENCES `accelerators`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `vc_partners` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`tier` text NOT NULL,
	`aliases` text
);
