import type { ExamRepository } from "@attainment/core/exams";
import type { DocumentScope } from "@attainment/core/documents";
import { and, eq, exists, desc, sql } from "drizzle-orm";
import { attempts, categories, documents, examCreations, exams, units } from "./schema/index.ts";
import { parent, ready, type StudyDb } from "./study.ts";

export function examRepository(db: StudyDb): ExamRepository {
  function owned(scope: DocumentScope) {
    return and(eq(exams.unitId, scope.unitId), exists(parent(db, scope)));
  }
  function access(scope: DocumentScope, id: string) {
    return and(owned(scope), eq(exams.id, id));
  }

  return {
    async index(ownerId) {
      return db.select({
        category: categories.name, categoryId: categories.id, title: units.title, unitId: units.id, total: sql<number>`count(*)`,
      }).from(exams).innerJoin(units, eq(units.id, exams.unitId))
        .innerJoin(categories, eq(categories.id, units.categoryId)).where(eq(categories.ownerId, ownerId))
        .groupBy(units.id).orderBy(categories.name, units.position);
    },
    async list(scope) {
      if (!await parent(db, scope).get()) return null;
      const rows = await db.select().from(exams).where(owned(scope)).orderBy(desc(exams.created));
      const history = await db.select({
        examId: attempts.examId, id: attempts.id, score: attempts.score, submitted: attempts.submitted,
      }).from(attempts).innerJoin(exams, eq(attempts.examId, exams.id))
        .where(owned(scope)).orderBy(desc(attempts.submitted));
      const grouped = new Map<string, typeof history>();
      for (const row of history) {
        if (!grouped.has(row.examId)) grouped.set(row.examId, []);
        grouped.get(row.examId)!.push(row);
      }
      return rows.map(exam => ({ ...exam, attempts: grouped.get(exam.id) ?? [] }));
    },
    async find(scope, id) {
      return await db.select().from(exams).where(access(scope, id)).get() ?? null;
    },
    async creation(scope, id) {
      const row = await db.select({ exam: exams }).from(examCreations)
        .leftJoin(exams, and(eq(examCreations.id, exams.id), eq(examCreations.unitId, exams.unitId)))
        .where(and(eq(examCreations.id, id), eq(examCreations.unitId, scope.unitId), exists(parent(db, scope)))).get();
      return row ? row.exam ?? "examDeleted" : null;
    },
    async insert(scope, id, selection, items) {
      const consumed = db.select({ id: examCreations.id }).from(examCreations).where(eq(examCreations.id, id));
      await db.run(sql`
        INSERT INTO exams (id, unit_id, document, created, items, selection)
        SELECT ${id}, unit_id, name, ${Date.now()}, ${JSON.stringify(items)}, ${JSON.stringify(selection)}
        FROM ${documents} WHERE ${ready(db, scope, selection.documentId)} AND NOT ${exists(consumed)}
        ON CONFLICT(id) DO NOTHING
      `);
    },
    async record(scope, examId, { id, score, submitted, answers }) {
      await db.run(sql`
        INSERT INTO exam_attempts (id, exam_id, submitted, score, answers)
        SELECT ${id}, ${examId}, ${submitted}, ${score}, ${JSON.stringify(answers)}
        FROM ${exams} WHERE ${access(scope, examId)}
        ON CONFLICT(id) DO NOTHING
      `);
    },
    async result(scope, examId, attemptId) {
      const row = await db.select({ attempt: attempts }).from(attempts)
        .innerJoin(exams, eq(attempts.examId, exams.id))
        .where(and(access(scope, examId), eq(attempts.id, attemptId))).get();
      return row?.attempt ?? null;
    },
    async remove(scope, id) {
      return !!(await db.delete(exams).where(access(scope, id)).returning({ id: exams.id })).length;
    },
  };
}
