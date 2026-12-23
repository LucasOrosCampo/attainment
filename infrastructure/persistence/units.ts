import type { UnitDetails, UnitRepository, UnitScope } from "@attainment/core/units";
import { and, eq, exists, notExists, sql } from "drizzle-orm";
import type { BaseSQLiteDatabase } from "drizzle-orm/sqlite-core";
import { cards, exams, categories, documents, units, unitCreations } from "./schema/index.ts";

const fields = { id: units.id, title: units.title, description: units.description, revision: units.revision };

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
    async insert(scope, details, key) {
      const id = key ?? crypto.randomUUID();
      const fingerprint = key ? await unitFingerprint(details) : null;
      // Append under the same write lock that verifies the parent and its owner.
      const [row] = await db.insert(units).select(sql`
        SELECT ${id}, ${categories.id}, ${details.title}, ${details.description},
          (SELECT coalesce(max(position), -1) + 1 FROM units WHERE category_id = ${categories.id}), 0, ${fingerprint}
        FROM ${categories} WHERE ${owned(scope)}
          AND NOT EXISTS (SELECT 1 FROM unit_creations WHERE id = ${id})
      `).onConflictDoNothing({ target: units.id }).returning(fields);
      if (row) return { unit: row, replayed: false };
      if (!key) return null;
      const previous = await db.select({ fingerprint: unitCreations.fingerprint, unit: fields }).from(categories)
        .leftJoin(unitCreations, and(eq(unitCreations.categoryId, categories.id), eq(unitCreations.id, key)))
        .leftJoin(units, eq(units.id, unitCreations.id)).where(owned(scope)).get();
      if (!previous) return null;
      if (previous.fingerprint !== fingerprint) return "conflict";
      return previous.unit ? { unit: previous.unit, replayed: true } : "deleted";
    },
    async update(scope, id, details, revision) {
      const ownedUnit = and(inCategory(scope), eq(units.id, id));
      const [row] = await db.update(units).set({ ...details, revision: sql`${units.revision} + 1` })
        .where(and(ownedUnit, eq(units.revision, revision))).returning(fields);
      if (row) return { unit: row, conflict: false };
      const current = await db.select(fields).from(units).where(ownedUnit).get();
      return current ? { unit: current, conflict: true } : null;
    },
    async remove(scope, id) {
      const ownedUnit = and(inCategory(scope), eq(units.id, id));
      const rows = await db.delete(units).where(and(
        ownedUnit,
        notExists(db.select({ id: cards.id }).from(cards).where(eq(cards.unitId, id))),
        notExists(db.select({ id: exams.id }).from(exams).where(eq(exams.unitId, id))),
        notExists(db.select({ id: documents.id }).from(documents).where(eq(documents.unitId, id))),
      )).returning({ id: units.id });
      if (rows.length) return true;
      return await db.select({ id: units.id }).from(units).where(ownedUnit).get() ? "notEmpty" : false;
    },
    async reorder(scope, { expectedIds, ids }) {
      // Compare the ordered IDs in the UPDATE itself. The uncorrelated subquery
      // reads the original order once, including after deletions leave gaps.
      const order = JSON.stringify(ids);
      const rows = await db.update(units).set({
        position: sql`(SELECT key FROM json_each(${order}) WHERE value = ${units.id})`,
      }).where(and(
        inCategory(scope),
        sql`(SELECT json_group_array(id) FROM (
          SELECT id FROM units WHERE category_id = ${scope.categoryId} ORDER BY position
        )) = ${JSON.stringify(expectedIds)}`,
      )).returning({ ...fields, position: units.position });
      if (!rows.length) {
        const parent = await db.select({ id: categories.id }).from(categories).where(owned(scope)).get();
        return parent ? "conflict" : "missing";
      }
      return rows.sort((a, b) => a.position - b.position).map(({ position: _position, ...unit }) => unit);
    },
  };
}

async function unitFingerprint({ title, description }: UnitDetails) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify([title, description])));
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
}
