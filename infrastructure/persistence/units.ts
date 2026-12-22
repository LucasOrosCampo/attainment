import type { UnitRepository, UnitScope } from "@attainment/core/units";
import { and, eq, exists, sql } from "drizzle-orm";
import type { BaseSQLiteDatabase } from "drizzle-orm/sqlite-core";
import { categories, units } from "./schema/index.ts";

const fields = { id: units.id, title: units.title, description: units.description };

export function unitRepository(db: BaseSQLiteDatabase<"async", unknown>): UnitRepository {
  function owned({ ownerId, categoryId }: UnitScope) {
    return and(eq(categories.id, categoryId), eq(categories.ownerId, ownerId));
  }

  function inCategory(scope: UnitScope) {
    return and(eq(units.categoryId, scope.categoryId),
      exists(db.select({ id: categories.id }).from(categories).where(owned(scope))));
  }

  return {
    async list(scope) {
      const rows = await db.select({
        category: { id: categories.id, name: categories.name, color: categories.color, icon: categories.icon },
        unit: fields,
      }).from(categories).leftJoin(units, eq(categories.id, units.categoryId))
        .where(owned(scope)).orderBy(units.position);
      if (!rows.length) return null;
      return { category: rows[0].category, units: rows.flatMap(row => row.unit ? [row.unit] : []) };
    },
    async insert(scope, details) {
      // Append under the same write lock that verifies the parent and its owner.
      const [row] = await db.insert(units).select(sql`
        SELECT ${crypto.randomUUID()}, ${categories.id}, ${details.title}, ${details.description},
          (SELECT coalesce(max(position), -1) + 1 FROM units WHERE category_id = ${categories.id})
        FROM ${categories} WHERE ${owned(scope)}
      `).returning(fields);
      return row ?? null;
    },
    async update(scope, id, details) {
      const [row] = await db.update(units).set(details)
        .where(and(inCategory(scope), eq(units.id, id))).returning(fields);
      return row ?? null;
    },
    async remove(scope, id) {
      const rows = await db.delete(units).where(and(inCategory(scope), eq(units.id, id)))
        .returning({ id: units.id });
      return rows.length === 1;
    },
    async reorder(scope, ids) {
      // A single statement works on SQLite and D1. Only a permutation of the
      // complete current set can change positions, even during concurrent edits.
      const order = JSON.stringify(ids);
      const rows = await db.update(units).set({
        position: sql`(SELECT key FROM json_each(${order}) WHERE value = ${units.id})`,
      }).where(and(
        inCategory(scope),
        sql`(SELECT count(*) FROM units WHERE category_id = ${scope.categoryId}) = ${ids.length}`,
        sql`NOT EXISTS (
          SELECT id FROM units WHERE category_id = ${scope.categoryId}
          EXCEPT SELECT value FROM json_each(${order})
        )`,
      )).returning({ ...fields, position: units.position });
      if (!rows.length) {
        const parent = await db.select({ id: categories.id }).from(categories).where(owned(scope)).get();
        return parent ? "conflict" : "missing";
      }
      return rows.sort((a, b) => a.position - b.position).map(({ id, title, description }) => ({ id, title, description }));
    },
  };
}
