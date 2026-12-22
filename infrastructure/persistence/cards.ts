import type { CardRepository } from "@attainment/core/cards";
import type { DocumentScope } from "@attainment/core/documents";
import { and, eq, exists, inArray, sql } from "drizzle-orm";
import { cards, documents } from "./schema/index.ts";
import { parent, ready, type StudyDb } from "./study.ts";

export function cardRepository(db: StudyDb): CardRepository {
  function owned(scope: DocumentScope) {
    return and(eq(cards.unitId, scope.unitId), exists(parent(db, scope)));
  }

  return {
    async list(scope) {
      if (!await parent(db, scope).get()) return null;
      return db.select().from(cards).where(owned(scope)).orderBy(sql`rowid`);
    },
    async insert(scope, documentId, rows) {
      const ids = rows.map(row => row.id);
      // One atomic batch. Replaying a lost response must not recreate a subset of a batch.
      const collision = db.select({ id: cards.id }).from(cards).where(inArray(cards.id, ids));
      await db.run(sql`
        INSERT INTO cards (id, unit_id, document, front, back, page, quote)
        SELECT value ->> 'id', unit_id, name, value ->> 'front', value ->> 'back', value ->> 'page', value ->> 'quote'
        FROM ${documents}, json_each(${JSON.stringify(rows)})
        WHERE ${ready(db, scope, documentId)} AND NOT ${exists(collision)}
      `);
      const saved = await db.select().from(cards).where(and(owned(scope), inArray(cards.id, ids)));
      return saved.filter(card => rows.some(row => row.id === card.id && row.front === card.front &&
        row.back === card.back && row.page === card.page && row.quote === card.quote));
    },
    async remove(scope, id) {
      return !!(await db.delete(cards).where(and(owned(scope), eq(cards.id, id))).returning({ id: cards.id })).length;
    },
  };
}
