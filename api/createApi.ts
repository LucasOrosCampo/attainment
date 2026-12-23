import { localAiRoutes, type LocalAiSettings } from "./local-ai.ts";
import { indexDto } from "@attainment/contracts/exams";
import { deckDto } from "@attainment/contracts/cards";
import { cardRoutes } from "./cards.ts";
import type { cardActions } from "@attainment/core/cards";
import { examRoutes } from "./exams.ts";
import type { examActions } from "@attainment/core/exams";
import { documentRoutes } from "./documents.ts";
import type { documentActions } from "@attainment/core/documents";
import { unitRoutes } from "./units.ts";
import type { unitActions } from "@attainment/core/units";
import { Hono } from "hono";
import { categoryDto, createCategoryRequest, updateCategoryRequest } from "@attainment/contracts/categories";
import type { createCategory, deleteCategory, updateCategory, listCategories } from "@attainment/core/categories";
import { validateJson } from "./validateJson.ts";

import type { AiProvider } from "@attainment/core/ai";
import { modelDto } from "@attainment/contracts/ai";

interface Dependencies {
  ai?: AiProvider;
  localAi?: LocalAiSettings;
  resolveCurrentUser(request: Request): Promise<string | null>;
  cards?: ReturnType<typeof cardActions>;
  exams?: ReturnType<typeof examActions>;
  documents?: ReturnType<typeof documentActions>;
  units: ReturnType<typeof unitActions>;
  createCategory: ReturnType<typeof createCategory>;
  updateCategory: ReturnType<typeof updateCategory>;
  deleteCategory: ReturnType<typeof deleteCategory>;
  listCategories: ReturnType<typeof listCategories>;
}

const categoryResponse = categoryDto.strip();
const categoryListResponse = categoryResponse.array();
const validateUpdate = validateJson(updateCategoryRequest, "Invalid category");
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

  if (deps.localAi) app.route("/api/local/openai", localAiRoutes(deps.localAi));
  app.get("/api/ai", c => c.json(modelDto.array().parse(deps.ai?.models ?? [])));

  app.get("/api/categories", async c => {
    const categories = await deps.listCategories(c.get("ownerId"));
    return c.json(categoryListResponse.parse(categories));
  });

  app.post("/api/categories", validateCategory, async c => {
    const result = await deps.createCategory(c.get("ownerId"), c.req.valid("json"));
    if (result.error === "duplicate") return c.json({ error: "Duplicate category" }, 409);
    if (result.error === "invalid") return c.json({ error: "Invalid category" }, 400);
    return c.json(categoryResponse.parse(result.category), 201);
  });

  app.put("/api/categories/:id", validateUpdate, async c => {
    const result = await deps.updateCategory(c.get("ownerId"), c.req.param("id"), c.req.valid("json"));
    if (result.error === "missing") return c.json({ error: "Category not found" }, 404);
    if (result.error === "duplicate") return c.json({ error: "Duplicate category" }, 409);
    if (result.error === "invalid") return c.json({ error: "Invalid category" }, 400);
    return c.json(categoryResponse.parse(result.category));
  });

  app.delete("/api/categories/:id", async c => {
    const deleted = await deps.deleteCategory(c.get("ownerId"), c.req.param("id"));
    if (deleted === "notEmpty") return c.json({ error: "Category contains units" }, 409);
    if (!deleted) return c.json({ error: "Category not found" }, 404);
    return c.body(null, 204);
  });
  app.route("/api/categories/:categoryId/units", unitRoutes(deps.units));
  app.route("/api/categories/:categoryId/units/:unitId/documents", documentRoutes(deps.documents));
  app.get("/api/cards", async c => c.json(deckDto.array().parse(await deps.cards?.decks(c.get("ownerId")) ?? [])));
  if (deps.cards) app.route("/api/categories/:categoryId/units/:unitId/cards", cardRoutes(deps.cards));
  app.get("/api/exams", async c => c.json(indexDto.array().parse(await deps.exams?.index(c.get("ownerId")) ?? [])));
  if (deps.exams) app.route("/api/categories/:categoryId/units/:unitId/exams", examRoutes(deps.exams));
  return app;
}
