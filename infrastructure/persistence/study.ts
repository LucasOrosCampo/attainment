import type { DocumentScope } from "@attainment/core/documents";
import { and, eq, exists } from "drizzle-orm";
import type { BaseSQLiteDatabase } from "drizzle-orm/sqlite-core";
import { categories, documents, units } from "./schema/index.ts";

export type StudyDb = BaseSQLiteDatabase<"async", unknown>;

export function parent(db: StudyDb, scope: DocumentScope) {
  return db.select({ id: units.id }).from(units).innerJoin(categories, eq(categories.id, units.categoryId))
    .where(and(eq(units.id, scope.unitId), eq(units.categoryId, scope.categoryId), eq(categories.ownerId, scope.ownerId)));
}

export function ready(db: StudyDb, scope: DocumentScope, id: string) {
  return and(eq(documents.id, id), eq(documents.unitId, scope.unitId),
    eq(documents.status, "ready"), exists(parent(db, scope)));
}
