import { sql } from "drizzle-orm";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import type { MigrationMeta } from "drizzle-orm/migrator";

export async function migrate(db: LibSQLDatabase, migrations: MigrationMeta[]) {
  // Drizzle rebuilds referenced tables with DROP + RENAME. SQLite ignores
  // changes to foreign_keys inside a transaction, including those in the SQL.
  await db.run("PRAGMA foreign_keys = OFF");
  try {
    // libSQL starts write transactions with BEGIN IMMEDIATE. Take the file's
    // write lock before reading the journal, including on the very first boot.
    await db.transaction(async tx => {
      await tx.run(sql`CREATE TABLE IF NOT EXISTS __drizzle_migrations (
        id SERIAL PRIMARY KEY, hash text NOT NULL, created_at numeric
      )`);
      const [last] = await tx.all<{ created_at: number }>(
        sql`SELECT created_at FROM __drizzle_migrations ORDER BY created_at DESC LIMIT 1`,
      );
      const unapplied = migrations.filter(migration => !last || migration.folderMillis > last.created_at);
      if (!unapplied.length) return;

      for (const migration of unapplied) {
        for (const statement of migration.sql) await tx.run(sql.raw(statement));
        await tx.run(sql`INSERT INTO __drizzle_migrations (hash, created_at)
          VALUES (${migration.hash}, ${migration.folderMillis})`);
      }

      const violations = await tx.all(sql`PRAGMA foreign_key_check`);
      if (violations.length) throw new Error("SQLite migration left invalid foreign key references");
    });
  } finally {
    await db.run("PRAGMA foreign_keys = ON");
  }
}
