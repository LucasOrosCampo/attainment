CREATE TABLE `deleted_document_imports` (
	`unit_id` text NOT NULL,
	`import_key` text NOT NULL,
	`fingerprint` text NOT NULL,
	PRIMARY KEY(`unit_id`, `import_key`),
	FOREIGN KEY (`unit_id`) REFERENCES `units`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `unit_creations` (
	`id` text PRIMARY KEY NOT NULL,
	`category_id` text NOT NULL,
	`fingerprint` text NOT NULL,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `unit_creations_category` ON `unit_creations` (`category_id`);
--> statement-breakpoint
ALTER TABLE `units` ADD `revision` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE `units` ADD `creation_fingerprint` text;
--> statement-breakpoint
CREATE TRIGGER `record_unit_creation` AFTER INSERT ON `units`
WHEN NEW.creation_fingerprint IS NOT NULL
BEGIN
	INSERT INTO `unit_creations` (`id`, `category_id`, `fingerprint`)
	VALUES (NEW.id, NEW.category_id, NEW.creation_fingerprint);
END;
--> statement-breakpoint
CREATE TRIGGER `record_deleted_document_import` BEFORE DELETE ON `documents`
WHEN OLD.status = 'deleting' AND OLD.import_key IS NOT NULL AND OLD.fingerprint IS NOT NULL
BEGIN
	INSERT INTO `deleted_document_imports` (`unit_id`, `import_key`, `fingerprint`)
	VALUES (OLD.unit_id, OLD.import_key, OLD.fingerprint);
END;
