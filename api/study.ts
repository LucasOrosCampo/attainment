import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { GenerationError } from "@attainment/core/ai";
import type { DocumentScope } from "@attainment/core/documents";

export function studyRouter() {
  const app = new Hono<{ Variables: { ownerId: string; scope: DocumentScope } }>();
  app.onError((error, c) => {
    if (error instanceof GenerationError) {
      const code = error.message;
      return c.json({ error: code }, code === "missing" ? 404 : code === "busy" ? 429 :
        code === "provider" ? 502 : code === "timeout" ? 504 : 422);
    }
    return c.json({ error: "study" }, 500);
  });
  app.use("*", bodyLimit({ maxSize: 128 * 1024, onError: c => c.json({ error: "limit" }, 413) }));
  app.use("*", async (c, next) => {
    c.set("scope", { ownerId: c.get("ownerId"), categoryId: c.req.param("categoryId")!, unitId: c.req.param("unitId")! });
    await next();
  });
  return app;
}
