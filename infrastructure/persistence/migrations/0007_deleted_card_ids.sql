CREATE TABLE `deleted_card_ids` (
	`id` text PRIMARY KEY NOT NULL,
	`unit_id` text NOT NULL,
	FOREIGN KEY (`unit_id`) REFERENCES `units`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `deleted_card_ids_unit` ON `deleted_card_ids` (`unit_id`);
--> statement-breakpoint
CREATE TRIGGER `record_deleted_card_id` AFTER DELETE ON `cards`
BEGIN
	INSERT INTO `deleted_card_ids` (`id`, `unit_id`) VALUES (OLD.id, OLD.unit_id)
	ON CONFLICT (`id`) DO NOTHING;
END;
