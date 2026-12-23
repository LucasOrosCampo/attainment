import { present } from "@attainment/core/cards";
import type { cardActions } from "@attainment/core/cards";
import { selection } from "@attainment/contracts/ai";
import { cardDto, manual, changeCard, preview, reviewEstimate, saveCards } from "@attainment/contracts/cards";
import { validateJson } from "./validateJson.ts";
import { studyRouter } from "./study.ts";

export function cardRoutes(actions: ReturnType<typeof cardActions>) {
  const app = studyRouter();
  app.get("/", async c => {
    const cards = await actions.list(c.get("scope"));
    return cards ? c.json(cardDto.array().parse(cards.map(card => present(card)))) : c.notFound();
  });
  app.post("/preview", validateJson(selection), async c => {
    const items = await actions.preview(c.get("scope"), c.req.valid("json"),
      raw => preview.safeParse(raw).data?.items, c.req.raw.signal);
    return items ? c.json(items) : c.json({ error: "model" }, 501);
  });
  app.post("/", validateJson(saveCards), async c => {
    const rows = await actions.save(c.get("scope"), c.req.valid("json"));
    if (!rows) return c.notFound();
    if (typeof rows === "string") return c.json({ error: rows }, rows === "citation" ? 422 : 409);
    return c.json(cardDto.array().parse(rows.map(card => present(card))), 201);
  });
  app.post("/manual", validateJson(manual), async c => {
    const row = await actions.manual(c.get("scope"), c.req.valid("json"));
    return row ? c.json([cardDto.parse(present(row))], 201) : c.notFound();
  });
  app.get("/:id/estimate", async c => {
    const estimate = await actions.estimate(c.get("scope"), c.req.param("id"));
    return estimate ? c.json(reviewEstimate.parse(estimate)) : c.notFound();
  });
  app.post("/:id", validateJson(changeCard), async c => {
    const row = await actions.change(c.get("scope"), c.req.param("id"), c.req.valid("json"));
    if (!row) return c.notFound();
    if (row === "conflict") return c.json({ error: "conflict" }, 409);
    return c.json([cardDto.parse(present(row))]);
  });
  app.delete("/:id", async c =>
    await actions.remove(c.get("scope"), c.req.param("id")) ? c.body(null, 204) : c.notFound());
  return app;
}
