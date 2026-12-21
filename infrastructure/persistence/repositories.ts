import type { CategoryRepository } from "@attainment/core/categories";
import type { UserRepository } from "@attainment/core/identity";
import { and, eq } from "drizzle-orm";
import type { BaseSQLiteDatabase } from "drizzle-orm/sqlite-core";
import { categories, users } from "./schema/index.ts";

const fields = { id: categories.id, name: categories.name };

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
      async insert(ownerId, name) {
        const [row] = await db.insert(categories).values({ id: crypto.randomUUID(), ownerId, name })
          .onConflictDoNothing({ target: [categories.ownerId, categories.name] }).returning(fields);
        return row ?? null;
      },
      async listByName(ownerId) {
        return db.select(fields).from(categories)
          .where(eq(categories.ownerId, ownerId)).orderBy(categories.name);
      },
    },
  };
}
