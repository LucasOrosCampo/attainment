import { Hono } from "hono";
import type { unitActions, UnitScope } from "@attainment/core/units";
import { categoryDto } from "@attainment/contracts/categories";
import { orderRequest, unitCollection, unitDto, unitRequest } from "@attainment/contracts/units";
import { validateJson } from "./validateJson.ts";

const unitResponse = unitDto.strip();
const listResponse = unitResponse.array();
const collectionResponse = unitCollection.extend({
  category: categoryDto.strip(), units: listResponse,
}).strip();

const validateUnit = validateJson(unitRequest, "Invalid unit");
const missing = { error: "Category or unit not found" };

export function unitRoutes(actions: ReturnType<typeof unitActions>) {
  const app = new Hono<{ Variables: { ownerId: string; scope: UnitScope } }>();

  app.use("*", async (c, next) => {
    c.set("scope", { ownerId: c.get("ownerId"), categoryId: c.req.param("categoryId")! });
    await next();
  });

  app.get("/", async c => {
    const result = await actions.list(c.get("scope"));
    if (!result) return c.json(missing, 404);
    return c.json(collectionResponse.parse(result));
  });

  app.post("/", validateUnit, async c => {
    const result = await actions.create(c.get("scope"), c.req.valid("json"));
    if (result === "invalid") return c.json({ error: "Invalid unit" }, 400);
    if (!result) return c.json(missing, 404);
    return c.json(unitResponse.parse(result), 201);
  });

  app.put("/order", validateJson(orderRequest, "Invalid order"), async c => {
    const result = await actions.reorder(c.get("scope"), c.req.valid("json"));
    if (result === "invalid") return c.json({ error: "Invalid order" }, 400);
    if (result === "missing") return c.json(missing, 404);
    if (result === "conflict") return c.json({ error: "Unit list changed" }, 409);
    return c.json(listResponse.parse(result));
  });

  app.put("/:id", validateUnit, async c => {
    const result = await actions.update(c.get("scope"), c.req.param("id"), c.req.valid("json"));
    if (result === "invalid") return c.json({ error: "Invalid unit" }, 400);
    if (!result) return c.json(missing, 404);
    return c.json(unitResponse.parse(result));
  });

  app.delete("/:id", async c => {
    const result = await actions.remove(c.get("scope"), c.req.param("id"));
    if (result === "notEmpty") return c.json({ error: "Unit contains documents" }, 409);
    if (!result) return c.json(missing, 404);
    return c.body(null, 204);
  });
  return app;
}
