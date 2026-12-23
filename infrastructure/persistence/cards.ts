import type { CardRepository } from "@attainment/core/cards";
import type { DocumentScope } from "@attainment/core/documents";
import { and, eq, exists, inArray, sql } from "drizzle-orm";
import { cards, categories, deletedCardIds, documents, units } from "./schema/index.ts";
import { parent, ready, type StudyDb } from "./study.ts";

export function cardRepository(db: StudyDb): CardRepository {
  function owned(scope: DocumentScope) {
    return and(eq(cards.unitId, scope.unitId), exists(parent(db, scope)));
  }

  return {
    async decks(ownerId) {
      return db.select({
        category: categories.name, categoryId: categories.id, title: units.title, unitId: units.id,
        total: sql<number>`count(*)`,
        due: sql<number>`sum(case when suspended = 0 and coalesce(json_extract(progress, '$.current.due'), 0) <= ${Date.now()} then 1 else 0 end)`,
      }).from(cards).innerJoin(units, eq(units.id, cards.unitId))
        .innerJoin(categories, eq(categories.id, units.categoryId)).where(eq(categories.ownerId, ownerId))
        .groupBy(units.id).orderBy(categories.name, units.position);
    },
    async manual(scope, input) {
      await db.run(sql`
        INSERT INTO cards (id, unit_id, document, front, back, page, quote)
        SELECT ${input.id}, ${scope.unitId}, '', ${input.front}, ${input.back}, 0, ''
        WHERE ${exists(parent(db, scope))}
          AND NOT ${exists(db.select({ id: deletedCardIds.id }).from(deletedCardIds).where(eq(deletedCardIds.id, input.id)))}
        ON CONFLICT(id) DO NOTHING
      `);
      const saved = await db.select().from(cards).where(and(owned(scope), eq(cards.id, input.id))).get();
      return saved && !saved.page && saved.front === input.front && saved.back === input.back ? saved : null;
    },
    async find(scope, id) {
      return await db.select().from(cards).where(and(owned(scope), eq(cards.id, id))).get() ?? null;
    },
    async update(scope, { id, version, progress, front, back, suspended }) {
      const [saved] = await db.update(cards).set({ front, back, progress, version, suspended })
        .where(and(owned(scope), eq(cards.id, id), eq(cards.version, version - 1))).returning();
      return saved ?? null;
    },
    async list(scope) {
      if (!await parent(db, scope).get()) return null;
      return db.select().from(cards).where(owned(scope)).orderBy(sql`rowid`);
    },
    async findByIds(scope, ids) {
      return db.select().from(cards).where(and(owned(scope), inArray(cards.id, ids)));
    },
    async hasDeletedIds(scope, ids) {
      const deleted = await db.select({ id: deletedCardIds.id }).from(deletedCardIds).where(and(
        eq(deletedCardIds.unitId, scope.unitId), exists(parent(db, scope)), inArray(deletedCardIds.id, ids),
      )).get();
      return deleted !== undefined;
    },
    async insert(scope, documentId, rows) {
      const ids = rows.map(row => row.id);
      // One atomic batch. Replaying a lost response must not recreate a subset of a batch.
      const collision = db.select({ id: cards.id }).from(cards).where(inArray(cards.id, ids));
      const deleted = db.select({ id: deletedCardIds.id }).from(deletedCardIds).where(inArray(deletedCardIds.id, ids));
      await db.run(sql`
        INSERT INTO cards (id, unit_id, document, document_id, front, back, page, quote)
        SELECT value ->> 'id', unit_id, name, documents.id, value ->> 'front', value ->> 'back', value ->> 'page', value ->> 'quote'
        FROM ${documents}, json_each(${JSON.stringify(rows)})
        WHERE ${ready(db, scope, documentId)} AND NOT ${exists(collision)} AND NOT ${exists(deleted)}
      `);
    },
    async remove(scope, id) {
      return !!(await db.delete(cards).where(and(owned(scope), eq(cards.id, id))).returning({ id: cards.id })).length;
    },
  };
}
