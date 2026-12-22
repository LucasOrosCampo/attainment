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
