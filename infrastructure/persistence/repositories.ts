import type { CategoryRepository } from "@attainment/core/categories";
import type { UserRepository } from "@attainment/core/identity";
import { and, eq, ne, notExists } from "drizzle-orm";
import type { BaseSQLiteDatabase } from "drizzle-orm/sqlite-core";
import { categories, users } from "./schema/index.ts";

const fields = { id: categories.id, name: categories.name, color: categories.color, icon: categories.icon };

function owned(ownerId: string, id: string) {
  return and(eq(categories.ownerId, ownerId), eq(categories.id, id));
}

export function repositories(db: BaseSQLiteDatabase<"async", unknown>): {
  users: UserRepository;
  categories: CategoryRepository;
} {
  return {
    users: {
      async findId({ provider, subject }) {
        const row = await db.select({ id: users.id }).from(users)
          .where(and(eq(users.provider, provider), eq(users.subject, subject))).get();
        return row?.id;
      },
      async insertIfAbsent({ provider, subject }) {
        await db.insert(users).values({ id: crypto.randomUUID(), provider, subject })
          .onConflictDoNothing({ target: [users.provider, users.subject] });
      },
    },
    categories: {
      async insert(ownerId, details) {
        const [row] = await db.insert(categories).values({ id: crypto.randomUUID(), ownerId, ...details })
          .onConflictDoNothing({ target: [categories.ownerId, categories.name] }).returning(fields);
        return row ?? null;
      },
      async update(ownerId, id, details) {
        // Check the unique name in the write itself, on SQLite and D1 alike.
        const conflict = db.select({ id: categories.id }).from(categories).where(and(
          eq(categories.ownerId, ownerId), eq(categories.name, details.name), ne(categories.id, id),
        ));
        const [row] = await db.update(categories).set(details)
          .where(and(owned(ownerId, id), notExists(conflict))).returning(fields);
        if (row) return row;
        const existing = await db.select({ id: categories.id }).from(categories).where(owned(ownerId, id)).get();
        return existing ? "duplicate" : "missing";
      },
      async remove(ownerId, id) {
        const rows = await db.delete(categories).where(owned(ownerId, id)).returning({ id: categories.id });
        return rows.length === 1;
      },
      async listByName(ownerId) {
        return db.select(fields).from(categories)
          .where(eq(categories.ownerId, ownerId)).orderBy(categories.name);
      },
    },
  };
}
