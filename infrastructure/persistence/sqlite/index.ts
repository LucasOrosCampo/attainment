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
  let timer: ReturnType<typeof setInterval> | undefined;
  const close = () => {
    clearInterval(timer);
    db.$client.close();
  };
  try {
    await db.run("PRAGMA foreign_keys = ON");
    // A second synchronous SQLite lock wait on this event loop would block
    // the first transaction from committing. Share only the in-flight work.
    if (!pending.has(url)) {
      const migrations = readMigrationFiles({ migrationsFolder });
      pending.set(url, migrate(db, migrations).finally(() => pending.delete(url)));
    }
    await pending.get(url);
    const repos = repositories(db);
    const { storage, extractor, reconcile } = localPdfs(realpathSync(directory));
    let sweeping = false;
    async function cleanDocuments() {
      if (sweeping) return;
      sweeping = true;
      try {
        await reconcile(repos.documents);
      } catch {
        // Keep the host available and retry any outstanding work on the next pass.
      } finally {
        sweeping = false;
      }
    }
    await cleanDocuments();
    timer = setInterval(() => { void cleanDocuments(); }, 60_000).unref();
    return { ...repos, pdfs: storage, extractor, close };
  } catch (error) {
    close();
    throw error;
  }
}
