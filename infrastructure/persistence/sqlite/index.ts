import { mkdirSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { sql } from "drizzle-orm";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { repositories } from "../repositories.ts";

const migrationsFolder = fileURLToPath(new URL("../migrations/", import.meta.url));
const pending = new Map<string, Promise<void>>();

async function migrate(db: LibSQLDatabase) {
  const migrations = readMigrationFiles({ migrationsFolder });
  // libSQL starts write transactions with BEGIN IMMEDIATE. Take the file's
  // write lock before reading the journal, including on the very first boot.
  await db.transaction(async tx => {
    await tx.run(sql`CREATE TABLE IF NOT EXISTS __drizzle_migrations (
      id SERIAL PRIMARY KEY, hash text NOT NULL, created_at numeric
    )`);
    const [last] = await tx.all<{ created_at: number }>(
      sql`SELECT created_at FROM __drizzle_migrations ORDER BY created_at DESC LIMIT 1`,
    );
    for (const migration of migrations) {
      if (last && last.created_at >= migration.folderMillis) continue;
      for (const statement of migration.sql) await tx.run(sql.raw(statement));
      await tx.run(sql`INSERT INTO __drizzle_migrations (hash, created_at)
        VALUES (${migration.hash}, ${migration.folderMillis})`);
    }
  });
}

export async function openDatabase(directory: string) {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const url = pathToFileURL(join(realpathSync(directory), "attainment.db")).href;
  const db = drizzle({ connection: { url, timeout: 5000 } });
  const close = () => db.$client.close();
  try {
    await db.run("PRAGMA foreign_keys = ON");
    // A second synchronous SQLite lock wait on this event loop would block
    // the first transaction from committing. Share only the in-flight work.
    if (!pending.has(url)) {
      pending.set(url, migrate(db).finally(() => pending.delete(url)));
    }
    await pending.get(url);
    return { ...repositories(db), close };
  } catch (error) {
    close();
    throw error;
  }
}
