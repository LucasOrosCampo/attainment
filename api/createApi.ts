import { Hono } from "hono";
import { createCategoryRequest, type CategoryDto } from "@attainment/contracts/categories";
import type { createCategory, listCategories } from "@attainment/core/categories";
import type { Identity, resolveUser } from "@attainment/core/identity";

interface Dependencies {
  identify(request: Request): Identity | null | Promise<Identity | null>;
  resolveUser: ReturnType<typeof resolveUser>;
  createCategory: ReturnType<typeof createCategory>;
  listCategories: ReturnType<typeof listCategories>;
}

function toDto({ id, name }: CategoryDto): CategoryDto {
  return { id, name };
}

export function createApi(deps: Dependencies) {
  const app = new Hono<{ Variables: { ownerId: string } }>();

  app.use("/api/*", async (c, next) => {
    c.header("Cache-Control", "private, no-store");
    const identity = await deps.identify(c.req.raw);
    if (!identity) return c.json({ error: "Unauthorized" }, 401);
    c.set("ownerId", await deps.resolveUser(identity));
    await next();
  });

  app.get("/api/categories", async c => {
    const categories = await deps.listCategories(c.get("ownerId"));
    return c.json(categories.map(toDto));
  });

  app.post("/api/categories", async c => {
    if (c.req.header("content-type")?.split(";")[0].trim() !== "application/json") {
      return c.json({ error: "Expected JSON" }, 415);
    }
    const input = createCategoryRequest.safeParse(await c.req.json().catch(() => null));
    if (!input.success) return c.json({ error: "Invalid category" }, 400);

    const result = await deps.createCategory(c.get("ownerId"), input.data.name);
    if (result.error === "duplicate") return c.json({ error: "Duplicate category" }, 409);
    if (result.error === "invalid") return c.json({ error: "Invalid category" }, 400);
    return c.json(toDto(result.category), 201);
  });
  return app;
}
