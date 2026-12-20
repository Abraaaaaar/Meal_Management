CREATE TABLE `deposits` (
	`id` text PRIMARY KEY NOT NULL,
	`period` text NOT NULL,
	`member` text NOT NULL,
	`date` text NOT NULL,
	`amount` integer NOT NULL,
	FOREIGN KEY (`period`) REFERENCES `periods`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`member`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `expenses` (
	`id` text PRIMARY KEY NOT NULL,
	`period` text NOT NULL,
	`date` text NOT NULL,
	`item` text NOT NULL,
	`quantity` text NOT NULL,
	`amount` integer NOT NULL,
	FOREIGN KEY (`period`) REFERENCES `periods`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `meals` (
	`id` text PRIMARY KEY NOT NULL,
	`period` text NOT NULL,
	`member` text NOT NULL,
	`date` text NOT NULL,
	`lunch` integer NOT NULL,
	`dinner` integer NOT NULL,
	FOREIGN KEY (`period`) REFERENCES `periods`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`member`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `daily_meals` ON `meals` (`period`,`member`,`date`);--> statement-breakpoint
CREATE TABLE `members` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`created` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `periods` (
	`id` text PRIMARY KEY NOT NULL,
	`month` text NOT NULL,
	`slot` integer,
	`closed` text,
	`created` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `active_period` ON `periods` (`slot`);