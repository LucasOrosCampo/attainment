ALTER TABLE `documents` ADD `status` text DEFAULT 'ready' NOT NULL;--> statement-breakpoint
ALTER TABLE `documents` ADD `import_key` text;--> statement-breakpoint
ALTER TABLE `documents` ADD `fingerprint` text;--> statement-breakpoint
ALTER TABLE `documents` ADD `expires_at` integer;--> statement-breakpoint
CREATE UNIQUE INDEX `documents_unit_id_import_key_unique` ON `documents` (`unit_id`,`import_key`);