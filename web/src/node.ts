import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { serve } from "@hono/node-server";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { z } from "zod";
import { createApi } from "./api.ts";

export const port = z.coerce.number().int().min(1).max(65535).default(3000).parse(process.env.PORT);

export async function openDatabase(directory: string) {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const url = pathToFileURL(resolve(directory, "attainment.db")).href;
  const db = drizzle(url);
  await db.run("PRAGMA foreign_keys = ON");
  await migrate(db, { migrationsFolder: fileURLToPath(new URL("../drizzle/", import.meta.url)) });
  return db;
}

export async function start(hostname: string, directory: string, identify: Parameters<typeof createApi>[1]) {
  const db = await openDatabase(directory);
  const api = createApi(db, identify);
  serve({ fetch: api.fetch, hostname, port }, () => {
    console.log(`Attainment API listening on http://${hostname}:${port}`);
  });
}
