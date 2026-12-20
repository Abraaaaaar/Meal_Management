CREATE TABLE `household_users` (
	`household` text NOT NULL,
	`email` text PRIMARY KEY NOT NULL,
	`user_id` text,
	`role` text NOT NULL,
	`member_id` text,
	`invited` text NOT NULL,
	FOREIGN KEY (`household`) REFERENCES `households`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `household_identity` ON `household_users` (`household`,`user_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `household_member_link` ON `household_users` (`household`,`member_id`);--> statement-breakpoint
CREATE TABLE `households` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`revision` integer DEFAULT 0 NOT NULL,
	`write_token` text
);
--> statement-breakpoint
CREATE TABLE `member_snapshots` (
	`id` text PRIMARY KEY NOT NULL,
	`period` text NOT NULL,
	`member` text NOT NULL,
	`name` text NOT NULL,
	FOREIGN KEY (`period`) REFERENCES `periods`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`member`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `period_member_snapshot` ON `member_snapshots` (`period`,`member`);--> statement-breakpoint
ALTER TABLE `members` ADD `removed` text;--> statement-breakpoint
INSERT INTO households(id,name,revision) VALUES ('mealhouse','Your household',0);
--> statement-breakpoint
INSERT INTO household_users(household,email,role,invited) VALUES ('mealhouse','dark.labib.69@gmail.com','owner',strftime('%Y-%m-%dT%H:%M:%fZ','now'));
--> statement-breakpoint
INSERT INTO member_snapshots(id,period,member,name) SELECT p.id||':'||m.id,p.id,m.id,m.name FROM periods p CROSS JOIN members m WHERE p.closed IS NOT NULL AND m.created<=p.closed;
