import { existsSync } from "node:fs";
import { join } from "node:path";
import { serveStatic } from "@hono/node-server/serve-static";
import { serve } from "@hono/node-server";
import { z } from "zod";
import { composeApi, type Identify } from "@attainment/hosts";
import { configuredAi } from "@attainment/infrastructure/ai";
import { openDatabase } from "@attainment/infrastructure/sqlite";

export const portSchema = z.coerce.number().int().min(1).max(65535).default(3000);

export async function start(hostname: string, port: number, directory: string, identify: Identify, webRoot?: string,
  localAi?: NonNullable<Parameters<typeof composeApi>[3]> & { ai: NonNullable<Parameters<typeof composeApi>[2]> },
) {
  const ai = localAi?.ai ?? configuredAi(process.env);
  const db = await openDatabase(directory);
  const api = composeApi(db, identify, ai, localAi);
  const serveWeb = webRoot && existsSync(join(webRoot, "index.html"));
  if (serveWeb) {
    const assets = serveStatic({ root: webRoot });
    const index = serveStatic({ root: webRoot, path: "index.html" });
    api.get("*", async (c, next) => {
      const path = c.req.path;
      if (path === "/api" || path.startsWith("/api/")) return c.notFound();
      if (!await identify(c.req.raw)) return c.body(null, 401);
      c.header("X-Frame-Options", "DENY");
      c.header("X-Content-Type-Options", "nosniff");
      c.header("Referrer-Policy", "no-referrer");
      c.header("Cache-Control", path.startsWith("/assets/") ? "public, max-age=3600" : "no-store");
      return path.startsWith("/assets/") ? assets(c, next) : index(c, next);
    });
  }
  const server = serve({ fetch: api.fetch, hostname, port }, () => {
    console.log(`Attainment ${serveWeb ? "Web" : "API"} listening on http://${hostname}:${port}`);
  });
  server.once("close", db.close);
  return server;
}
