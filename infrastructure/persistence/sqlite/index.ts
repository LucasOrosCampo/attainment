import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { repositories } from "../repositories.ts";

export async function openDatabase(directory: string) {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const url = pathToFileURL(resolve(directory, "attainment.db")).href;
  const db = drizzle(url);
  const close = () => db.$client.close();
  try {
    await db.run("PRAGMA foreign_keys = ON");
    await migrate(db, { migrationsFolder: fileURLToPath(new URL("../migrations/", import.meta.url)) });
    return { ...repositories(db), close };
  } catch (error) {
    close();
    throw error;
  }
}
