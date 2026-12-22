CREATE TABLE `documents` (
	`id` text PRIMARY KEY NOT NULL,
	`unit_id` text NOT NULL,
	`name` text NOT NULL,
	`bytes` integer NOT NULL,
	`page_count` integer NOT NULL,
	`ocr_pages` integer NOT NULL,
	`last_page` integer NOT NULL,
	`pages` text NOT NULL,
	FOREIGN KEY (`unit_id`) REFERENCES `units`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `documents_unit` ON `documents` (`unit_id`);