import { mkdirSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { drizzle } from "drizzle-orm/libsql";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { localPdfs } from "../../documents/local.ts";
import { repositories } from "../repositories.ts";
import { migrate } from "./migrate.ts";

const migrationsFolder = fileURLToPath(new URL("../migrations/", import.meta.url));
const pending = new Map<string, Promise<void>>();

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
      const migrations = readMigrationFiles({ migrationsFolder });
      pending.set(url, migrate(db, migrations).finally(() => pending.delete(url)));
    }
    await pending.get(url);
    return { ...repositories(db), pdfs: localPdfs(realpathSync(directory)), close };
  } catch (error) {
    close();
    throw error;
  }
}
