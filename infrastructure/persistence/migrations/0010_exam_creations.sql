CREATE TABLE `exam_creations` (
	`id` text PRIMARY KEY NOT NULL,
	`unit_id` text NOT NULL,
	FOREIGN KEY (`unit_id`) REFERENCES `units`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `exam_creations_unit` ON `exam_creations` (`unit_id`);
--> statement-breakpoint
INSERT INTO `exam_creations` (`id`, `unit_id`) SELECT `id`, `unit_id` FROM `exams`;
--> statement-breakpoint
CREATE TRIGGER `record_exam_creation` AFTER INSERT ON `exams`
BEGIN
	INSERT INTO `exam_creations` (`id`, `unit_id`) VALUES (NEW.id, NEW.unit_id);
END;
