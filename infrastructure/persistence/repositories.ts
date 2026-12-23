import type { CardRepository } from "@attainment/core/cards";
import { cardRepository } from "./cards.ts";
import type { ExamRepository } from "@attainment/core/exams";
import { examRepository } from "./exams.ts";
import type { DocumentRepository } from "@attainment/core/documents";
import { documentRepository } from "./documents.ts";
import type { CategoryRepository } from "@attainment/core/categories";
import type { UserRepository } from "@attainment/core/identity";
import type { UnitRepository } from "@attainment/core/units";
import { and, eq, ne, notExists } from "drizzle-orm";
import type { BaseSQLiteDatabase } from "drizzle-orm/sqlite-core";
import { categories, units, users } from "./schema/index.ts";
import { unitRepository } from "./units.ts";

const fields = { id: categories.id, name: categories.name, color: categories.color, icon: categories.icon };

function owned(ownerId: string, id: string) {
  return and(eq(categories.ownerId, ownerId), eq(categories.id, id));
}

export function repositories(db: BaseSQLiteDatabase<"async", unknown>): {
  users: UserRepository;
  categories: CategoryRepository;
  cards: CardRepository;
  exams: ExamRepository;
  documents: DocumentRepository;
  units: UnitRepository;
} {
  return {
    cards: cardRepository(db),
    exams: examRepository(db),
    documents: documentRepository(db),
    units: unitRepository(db),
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
        const children = db.select({ id: units.id }).from(units).where(eq(units.categoryId, id));
        const rows = await db.delete(categories).where(and(owned(ownerId, id), notExists(children)))
          .returning({ id: categories.id });
        if (rows.length) return true;
        const parent = await db.select({ id: categories.id }).from(categories).where(owned(ownerId, id)).get();
        return parent ? "notEmpty" : false;
      },
      async listByName(ownerId) {
        return db.select(fields).from(categories)
          .where(eq(categories.ownerId, ownerId)).orderBy(categories.name);
      },
    },
  };
}
