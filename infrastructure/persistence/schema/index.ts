import { categoryColors, categoryIcons } from "@attainment/core/categories";
import { index, integer, primaryKey, sqliteTable, text, unique } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: text().primaryKey(),
  provider: text().notNull(),
  subject: text().notNull(),
}, table => [unique().on(table.provider, table.subject)]);

export const categories = sqliteTable("categories", {
  id: text().primaryKey(),
  ownerId: text("owner_id").notNull().references(() => users.id),
  name: text().notNull(),
  color: text({ enum: categoryColors }).notNull().default("teal"),
  icon: text({ enum: categoryIcons }).notNull().default("book"),
}, table => [unique().on(table.ownerId, table.name)]);

export const units = sqliteTable("units", {
  id: text().primaryKey(),
  categoryId: text("category_id").notNull().references(() => categories.id, { onDelete: "restrict" }),
  title: text().notNull(),
  description: text().notNull().default(""),
  position: integer().notNull(),
  revision: integer().notNull().default(0),
  creationFingerprint: text("creation_fingerprint"),
}, table => [index("units_category_position").on(table.categoryId, table.position)]);

export const unitCreations = sqliteTable("unit_creations", {
  id: text().primaryKey(),
  categoryId: text("category_id").notNull().references(() => categories.id, { onDelete: "cascade" }),
  fingerprint: text().notNull(),
}, table => [index("unit_creations_category").on(table.categoryId)]);

export const documents = sqliteTable("documents", {
  id: text().primaryKey(),
  unitId: text("unit_id").notNull().references(() => units.id, { onDelete: "restrict" }),
  name: text().notNull(),
  bytes: integer().notNull(),
  pageCount: integer("page_count").notNull(),
  ocrPages: integer("ocr_pages").notNull(),
  lastPage: integer("last_page").notNull(),
  status: text({ enum: ["importing", "ready", "deleting", "discarding"] }).notNull().default("ready"),
  importKey: text("import_key"),
  fingerprint: text(),
  expiresAt: integer("expires_at"),
  pages: text({ mode: "json" }).$type<import("@attainment/core/documents").PageText[]>().notNull(),
  readingRevision: integer("reading_revision").notNull().default(0),
}, table => [
  index("documents_unit").on(table.unitId),
  unique().on(table.unitId, table.importKey),
]);

export const deletedDocumentImports = sqliteTable("deleted_document_imports", {
  unitId: text("unit_id").notNull().references(() => units.id, { onDelete: "cascade" }),
  importKey: text("import_key").notNull(),
  fingerprint: text().notNull(),
}, table => [primaryKey({ columns: [table.unitId, table.importKey] })]);

// A citation is a snapshot. Removing the PDF does not erase study material.
export const cards = sqliteTable("cards", {
  id: text().primaryKey(),
  unitId: text("unit_id").notNull().references(() => units.id, { onDelete: "restrict" }),
  document: text().notNull(),
  // Keep the original ID after deletion. Earlier rows have unknown provenance.
  documentId: text("document_id"),
  front: text().notNull(),
  back: text().notNull(),
  page: integer().notNull(),
  quote: text().notNull(),
  version: integer().notNull().default(0),
  suspended: integer({ mode: "boolean" }).notNull().default(false),
  progress: text({ mode: "json" }).$type<import("@attainment/core/cards").Progress>(),
}, table => [index("cards_unit").on(table.unitId)]);

// Keep only consumed IDs after deletion. Removing the unit also removes these records.
export const deletedCardIds = sqliteTable("deleted_card_ids", {
  id: text().primaryKey(),
  unitId: text("unit_id").notNull().references(() => units.id, { onDelete: "cascade" }),
}, table => [index("deleted_card_ids_unit").on(table.unitId)]);

export const exams = sqliteTable("exams", {
  id: text().primaryKey(),
  unitId: text("unit_id").notNull().references(() => units.id, { onDelete: "restrict" }),
  document: text().notNull(),
  created: integer().notNull(),
  items: text({ mode: "json" }).$type<import("@attainment/core/exams").Question[]>().notNull(),
  selection: text({ mode: "json" }).$type<import("@attainment/core/ai").Selection>().notNull(),
}, table => [index("exams_unit").on(table.unitId)]);

export const attempts = sqliteTable("exam_attempts", {
  id: text().primaryKey(),
  examId: text("exam_id").notNull().references(() => exams.id, { onDelete: "cascade" }),
  submitted: integer().notNull(),
  score: integer().notNull(),
  answers: text({ mode: "json" }).$type<number[]>().notNull(),
}, table => [index("attempts_exam").on(table.examId)]);

// Keep consumed creation IDs after deleting an exam or its PDF.
export const examCreations = sqliteTable("exam_creations", {
  id: text().primaryKey(),
  unitId: text("unit_id").notNull().references(() => units.id, { onDelete: "cascade" }),
}, table => [index("exam_creations_unit").on(table.unitId)]);
