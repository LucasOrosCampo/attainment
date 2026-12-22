import type { DocumentRepository, DocumentScope } from "@attainment/core/documents";
import { and, eq, exists, sql } from "drizzle-orm";
import type { BaseSQLiteDatabase } from "drizzle-orm/sqlite-core";
import { categories, documents, units } from "./schema/index.ts";

const fields = {
  id: documents.id, name: documents.name, bytes: documents.bytes, pageCount: documents.pageCount,
  ocrPages: documents.ocrPages, lastPage: documents.lastPage,
};

export function documentRepository(db: BaseSQLiteDatabase<"async", unknown>): DocumentRepository {
  function parent(scope: DocumentScope) {
    return db.select({ id: units.id }).from(units).innerJoin(categories, eq(categories.id, units.categoryId))
      .where(and(eq(units.id, scope.unitId), eq(categories.id, scope.categoryId), eq(categories.ownerId, scope.ownerId)));
  }
  function owned(scope: DocumentScope, id: string) {
    return and(eq(documents.id, id), eq(documents.unitId, scope.unitId), exists(parent(scope)));
  }
  return {
    async list(scope) {
      const unit = parent(scope).as("parent");
      const rows = await db.select({ document: fields }).from(unit)
        .leftJoin(documents, eq(documents.unitId, unit.id)).orderBy(documents.name, documents.id);
      return rows.length ? rows.flatMap(row => row.document ? [row.document] : []) : null;
    },
    async insert(scope, info, pages) {
      const rows = await db.insert(documents).select(sql`
        SELECT ${info.id}, ${scope.unitId}, ${info.name}, ${info.bytes}, ${info.pageCount},
          ${info.ocrPages}, ${info.lastPage}, ${JSON.stringify(pages)}
        WHERE ${exists(parent(scope))}
      `).returning({ id: documents.id });
      return rows.length === 1;
    },
    async find(scope, id) {
      return await db.select(fields).from(documents).where(owned(scope, id)).get() ?? null;
    },
    async text(scope, id) {
      const row = await db.select({ pages: documents.pages }).from(documents).where(owned(scope, id)).get();
      return row?.pages ?? null;
    },
    async update(scope, id, change) {
      const rows = await db.update(documents).set(change).where(owned(scope, id)).returning({ id: documents.id });
      return rows.length === 1;
    },
    async remove(scope, id) {
      const rows = await db.delete(documents).where(owned(scope, id)).returning({ id: documents.id });
      return rows.length === 1;
    },
  };
}
