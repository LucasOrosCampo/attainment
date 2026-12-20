import { sqliteTable, text, unique } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: text().primaryKey(),
  provider: text().notNull(),
  subject: text().notNull(),
}, table => [unique().on(table.provider, table.subject)]);

export const categories = sqliteTable("categories", {
  id: text().primaryKey(),
  ownerId: text("owner_id").notNull().references(() => users.id),
  name: text().notNull(),
}, table => [unique().on(table.ownerId, table.name)]);
