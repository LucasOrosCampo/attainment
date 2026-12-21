import { serve } from "@hono/node-server";
import { z } from "zod";
import { composeApi, type Identify } from "@attainment/hosts";
import { openDatabase } from "@attainment/infrastructure/sqlite";

export const portSchema = z.coerce.number().int().min(1).max(65535).default(3000);

export async function start(hostname: string, port: number, directory: string, identify: Identify) {
  const db = await openDatabase(directory);
  const api = composeApi(db, identify);
  const server = serve({ fetch: api.fetch, hostname, port }, () => {
    console.log(`Attainment API listening on http://${hostname}:${port}`);
  });
  server.once("close", db.close);
}
