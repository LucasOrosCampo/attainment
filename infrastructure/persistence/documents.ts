import type { DocumentRepository, DocumentScope } from "@attainment/core/documents";
import { and, eq, exists, inArray, lte, sql } from "drizzle-orm";
import type { BaseSQLiteDatabase } from "drizzle-orm/sqlite-core";
import { categories, deletedDocumentImports, documents, units } from "./schema/index.ts";

const fields = {
  id: documents.id, name: documents.name, bytes: documents.bytes, pageCount: documents.pageCount,
  ocrPages: documents.ocrPages, lastPage: documents.lastPage, readingRevision: documents.readingRevision,
};

export function documentRepository(db: BaseSQLiteDatabase<"async", unknown>): DocumentRepository {
  function parent(scope: DocumentScope) {
    return db.select({ id: units.id }).from(units).innerJoin(categories, eq(categories.id, units.categoryId))
      .where(and(eq(units.id, scope.unitId), eq(categories.id, scope.categoryId), eq(categories.ownerId, scope.ownerId)));
  }
  function owned(scope: DocumentScope, id: string) {
    return and(eq(documents.id, id), eq(documents.unitId, scope.unitId), exists(parent(scope)));
  }
  const ready = eq(documents.status, "ready");
  const visible = inArray(documents.status, ["ready", "deleting"]);
  const cleanup = inArray(documents.status, ["deleting", "discarding"]);
  const importing = eq(documents.status, "importing");

  return {
    async list(scope) {
      const unit = parent(scope).as("parent");
      const rows = await db.select({ document: { ...fields, status: documents.status } }).from(unit)
        .leftJoin(documents, and(eq(documents.unitId, unit.id), visible)).orderBy(documents.name, documents.id);
      if (!rows.length) return null;
      return rows.flatMap(({ document }) => {
        if (!document) return [];
        const { status, ...info } = document;
        return [status === "deleting" ? { ...info, deletionPending: true } : info];
      });
    },
    async reserve(scope, input) {
      const { id, name, bytes, importKey, fingerprint, expiresAt } = input;
      const reservation = { ...fields, status: documents.status, fingerprint: documents.fingerprint };
      const [created] = await db.insert(documents).select(sql`
        SELECT ${id}, ${scope.unitId}, ${name}, ${bytes}, 0, 0, 1, 'importing',
          ${importKey}, ${fingerprint}, ${expiresAt}, '[]', 0
        WHERE ${exists(parent(scope))}
          AND NOT EXISTS (SELECT 1 FROM deleted_document_imports WHERE unit_id = ${scope.unitId} AND import_key = ${importKey})
      `).onConflictDoNothing({ target: [documents.unitId, documents.importKey] }).returning(reservation);
      if (created) return created;
      if (!importKey) return null;
      const current = await db.select(reservation).from(documents).where(and(
        eq(documents.unitId, scope.unitId), eq(documents.importKey, importKey), exists(parent(scope)),
      )).get();
      if (current) return current;
      const deleted = await db.select({ fingerprint: deletedDocumentImports.fingerprint }).from(deletedDocumentImports)
        .where(and(eq(deletedDocumentImports.unitId, scope.unitId), eq(deletedDocumentImports.importKey, importKey),
          exists(parent(scope)))).get();
      return deleted ? deleted.fingerprint === fingerprint ? "importDeleted" : "keyConflict" : null;
    },
    async finish(scope, { id, pageCount, ocrPages }, pages) {
      const rows = await db.update(documents).set({ status: "ready", pageCount, ocrPages, pages, expiresAt: null })
        .where(and(owned(scope, id), importing)).returning({ id: documents.id });
      return rows.length === 1;
    },
    async find(scope, id) {
      return await db.select(fields).from(documents).where(and(owned(scope, id), ready)).get() ?? null;
    },
    async text(scope, id) {
      const row = await db.select({ pages: documents.pages }).from(documents).where(and(owned(scope, id), ready)).get();
      return row?.pages ?? null;
    },
    async update(scope, id, change) {
      const target = and(owned(scope, id), ready);
      if ("name" in change) {
        const rows = await db.update(documents).set(change).where(target).returning({ id: documents.id });
        return rows.length === 1;
      }
      const rows = await db.update(documents).set({
        lastPage: change.lastPage, readingRevision: sql`${documents.readingRevision} + 1`,
      }).where(and(target, eq(documents.readingRevision, change.readingRevision))).returning({ id: documents.id });
      return rows.length === 1;
    },
    async beginDelete(scope, id) {
      const rows = await db.update(documents).set({ status: "deleting" })
        .where(and(owned(scope, id), visible)).returning({ id: documents.id });
      return rows.length === 1;
    },
    async discardImport(id) {
      const rows = await db.update(documents).set({ status: "discarding" })
        .where(and(eq(documents.id, id), importing)).returning({ id: documents.id });
      return rows.length === 1;
    },
    async finishDelete(id) {
      await db.delete(documents).where(and(eq(documents.id, id), cleanup));
    },
    async pendingCleanup(now) {
      await db.update(documents).set({ status: "discarding" })
        .where(and(importing, lte(documents.expiresAt, now)));
      return (await db.select({ id: documents.id }).from(documents).where(cleanup)).map(row => row.id);
    },
    async hasFile(id) {
      return !!await db.select({ id: documents.id }).from(documents).where(eq(documents.id, id)).get();
    },
  };
}
