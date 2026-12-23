CREATE TABLE `cards` (
	`id` text PRIMARY KEY NOT NULL,
	`unit_id` text NOT NULL,
	`document` text NOT NULL,
	`front` text NOT NULL,
	`back` text NOT NULL,
	`page` integer NOT NULL,
	`quote` text NOT NULL,
	FOREIGN KEY (`unit_id`) REFERENCES `units`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `cards_unit` ON `cards` (`unit_id`);