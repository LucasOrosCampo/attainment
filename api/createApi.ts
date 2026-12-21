import { Hono } from "hono";
import { categoryDto, createCategoryRequest } from "@attainment/contracts/categories";
import type { createCategory, listCategories } from "@attainment/core/categories";
import { validateJson } from "./validateJson.ts";

interface Dependencies {
  resolveCurrentUser(request: Request): Promise<string | null>;
  createCategory: ReturnType<typeof createCategory>;
  listCategories: ReturnType<typeof listCategories>;
}

const categoryResponse = categoryDto.strip();
const categoryListResponse = categoryResponse.array();
const validateCategory = validateJson(createCategoryRequest, "Invalid category");

export function createApi(deps: Dependencies) {
  const app = new Hono<{ Variables: { ownerId: string } }>();

  app.use("/api/*", async (c, next) => {
    c.header("Cache-Control", "private, no-store");
    const ownerId = await deps.resolveCurrentUser(c.req.raw);
    if (!ownerId) return c.json({ error: "Unauthorized" }, 401);
    c.set("ownerId", ownerId);
    await next();
  });

  app.get("/api/categories", async c => {
    const categories = await deps.listCategories(c.get("ownerId"));
    return c.json(categoryListResponse.parse(categories));
  });

  app.post("/api/categories", validateCategory, async c => {
    const { name } = c.req.valid("json");
    const result = await deps.createCategory(c.get("ownerId"), name);
    if (result.error === "duplicate") return c.json({ error: "Duplicate category" }, 409);
    if (result.error === "invalid") return c.json({ error: "Invalid category" }, 400);
    return c.json(categoryResponse.parse(result.category), 201);
  });
  return app;
}
