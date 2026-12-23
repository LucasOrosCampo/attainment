import { readFile } from "node:fs/promises";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import { readMigrationFiles, type MigrationMeta } from "drizzle-orm/migrator";
import { expect, test } from "vitest";
import { migrate } from "../infrastructure/persistence/sqlite/migrate.ts";

const initial = readMigrationFiles({ migrationsFolder: "infrastructure/persistence/migrations" }).slice(0, 2);
const next = { folderMillis: initial.at(-1)!.folderMillis + 1, hash: "test", bps: true };

async function seed(db: LibSQLDatabase) {
  await migrate(db, initial);
  await db.run("INSERT INTO users (id, provider, subject) VALUES ('u1', 'local', 'owner')");
  await db.run("INSERT INTO categories (id, owner_id, name) VALUES ('c1', 'u1', 'Medicina')");
}

test("Drizzle can rebuild users with a CHECK while categories reference the table", async ({ onTestFinished }) => {
  const db = drizzle(":memory:");
  onTestFinished(() => db.$client.close());
  await seed(db);
  const sql = await readFile(new URL("./fixtures/rebuild-users.sql", import.meta.url), "utf8");
  const rebuild: MigrationMeta = { ...next, sql: sql.split("--> statement-breakpoint") };

  await migrate(db, [...initial, rebuild]);
  expect(await db.all("SELECT * FROM users")).toEqual([{ id: "u1", provider: "local", subject: "owner" }]);
  expect(await db.all("SELECT id, owner_id, name FROM categories"))
    .toEqual([{ id: "c1", owner_id: "u1", name: "Medicina" }]);
  expect(await db.all("PRAGMA foreign_key_check")).toEqual([]);
  await expect(db.$client.execute("UPDATE users SET provider = ''")).rejects.toThrow(/CHECK constraint failed/);
  await expect(db.$client.execute("DELETE FROM users")).rejects.toThrow(/FOREIGN KEY constraint failed/);
});

test("orphaned references roll back both the data and the migration journal", async ({ onTestFinished }) => {
  const db = drizzle(":memory:");
  onTestFinished(() => db.$client.close());
  await seed(db);
  const invalid = { ...next, sql: ["DELETE FROM users"] };

  await expect(migrate(db, [...initial, invalid])).rejects.toThrow(/invalid foreign key references/);
  expect(await db.all("SELECT id FROM users")).toEqual([{ id: "u1" }]);
  expect(await db.all("SELECT hash FROM __drizzle_migrations WHERE hash = 'test'")).toEqual([]);
  await expect(db.$client.execute("DELETE FROM users")).rejects.toThrow(/FOREIGN KEY constraint failed/);
});

test("the card provenance migration preserves cards from the earlier schema", async ({ onTestFinished }) => {
  const db = drizzle(":memory:");
  onTestFinished(() => db.$client.close());
  await seed(db);
  const migrations = readMigrationFiles({ migrationsFolder: "infrastructure/persistence/migrations" });
  await migrate(db, migrations.slice(0, 6));
  await db.run("INSERT INTO units (id, category_id, title, position) VALUES ('unit', 'c1', 'Corazón', 0)");
  await db.run(`
    INSERT INTO cards (id, unit_id, document, front, back, page, quote)
    VALUES ('card', 'unit', 'Apuntes', 'Pregunta', 'Respuesta', 1, 'Texto original')
  `);

  await migrate(db, migrations);
  expect(await db.all("SELECT id, document, document_id, front, back FROM cards")).toEqual([
    { id: "card", document: "Apuntes", document_id: null, front: "Pregunta", back: "Respuesta" },
  ]);
  expect(await db.all("PRAGMA foreign_key_check")).toEqual([]);
});

test("upgrading the earlier FSRS branch applies the missing document migrations without losing reviews", async ({ onTestFinished }) => {
  const db = drizzle(":memory:");
  onTestFinished(() => db.$client.close());
  await seed(db);
  const migrations = readMigrationFiles({ migrationsFolder: "infrastructure/persistence/migrations" });
  const review = migrations.find(migration => migration.folderMillis === 1797978477606)!;
  await migrate(db, [...migrations.slice(0, 6), review]);
  await db.run("INSERT INTO units (id, category_id, title, position) VALUES ('unit', 'c1', 'Corazón', 0)");
  await db.run(`
    INSERT INTO cards (id, unit_id, document, front, back, page, quote, version, suspended, progress)
    VALUES ('card', 'unit', 'Apuntes', 'Pregunta', 'Respuesta', 1, 'Texto original', 2, 1, '{"current":{"due":123}}')
  `);
  await migrate(db, migrations);
  expect(await db.all("SELECT id, document_id, version, suspended, progress FROM cards")).toEqual([
    { id: "card", document_id: null, version: 2, suspended: 1, progress: '{"current":{"due":123}}' },
  ]);
  await db.run("DELETE FROM cards WHERE id = 'card'");
  expect(await db.all("SELECT id, unit_id FROM deleted_card_ids")).toEqual([{ id: "card", unit_id: "unit" }]);
});

test("upgrading an existing exam preserves its result and records its creation ID", async ({ onTestFinished }) => {
  const db = drizzle(":memory:");
  onTestFinished(() => db.$client.close());
  await seed(db);
  const migrations = readMigrationFiles({ migrationsFolder: "infrastructure/persistence/migrations" });
  const review = migrations.find(migration => migration.folderMillis === 1797978477606)!;
  const exams = migrations.find(migration => migration.folderMillis === 1797978791766)!;
  await migrate(db, [...migrations.slice(0, 6), review, exams]);
  await db.run("INSERT INTO units (id, category_id, title, position) VALUES ('unit', 'c1', 'Corazón', 0)");
  await db.run(`INSERT INTO exams (id, unit_id, document, created, items, selection)
    VALUES ('exam', 'unit', 'Apuntes', 1, '[]', '{}')`);
  await db.run(`INSERT INTO exam_attempts (id, exam_id, submitted, score, answers)
    VALUES ('attempt', 'exam', 2, 1, '[1]')`);
  await migrate(db, migrations);
  expect(await db.all("SELECT id, score FROM exam_attempts")).toEqual([{ id: "attempt", score: 1 }]);
  await db.run("DELETE FROM exams WHERE id = 'exam'");
  expect(await db.all("SELECT id, unit_id FROM exam_creations")).toEqual([{ id: "exam", unit_id: "unit" }]);
  expect(await db.all("SELECT id FROM exam_attempts")).toEqual([]);
});
