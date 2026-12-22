import { Hono } from "hono";
import type { unitActions, UnitScope } from "@attainment/core/units";
import { orderRequest, unitCollection, unitDto, unitList, unitRequest } from "@attainment/contracts/units";
import { validateJson } from "./validateJson.ts";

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
    return c.json(unitCollection.parse(result));
  });

  app.post("/", validateUnit, async c => {
    const result = await actions.create(c.get("scope"), c.req.valid("json"));
    if (result === "invalid") return c.json({ error: "Invalid unit" }, 400);
    if (!result) return c.json(missing, 404);
    return c.json(unitDto.parse(result), 201);
  });

  app.put("/order", validateJson(orderRequest, "Invalid order"), async c => {
    const result = await actions.reorder(c.get("scope"), c.req.valid("json").ids);
    if (result === "invalid") return c.json({ error: "Invalid order" }, 400);
    if (result === "missing") return c.json(missing, 404);
    if (result === "conflict") return c.json({ error: "Unit list changed" }, 409);
    return c.json(unitList.parse(result));
  });

  app.put("/:id", validateUnit, async c => {
    const result = await actions.update(c.get("scope"), c.req.param("id"), c.req.valid("json"));
    if (result === "invalid") return c.json({ error: "Invalid unit" }, 400);
    if (!result) return c.json(missing, 404);
    return c.json(unitDto.parse(result));
  });

  app.delete("/:id", async c => {
    if (!await actions.remove(c.get("scope"), c.req.param("id"))) return c.json(missing, 404);
    return c.body(null, 204);
  });
  return app;
}
