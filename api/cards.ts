import type { cardActions } from "@attainment/core/cards";
import { selection } from "@attainment/contracts/ai";
import { cardDto, preview, saveCards } from "@attainment/contracts/cards";
import { validateJson } from "./validateJson.ts";
import { studyRouter } from "./study.ts";

export function cardRoutes(actions: ReturnType<typeof cardActions>) {
  const app = studyRouter();
  app.get("/", async c => {
    const cards = await actions.list(c.get("scope"));
    return cards ? c.json(cardDto.array().parse(cards)) : c.notFound();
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
    return c.json(cardDto.array().parse(rows), 201);
  });
  app.delete("/:id", async c =>
    await actions.remove(c.get("scope"), c.req.param("id")) ? c.body(null, 204) : c.notFound());
  return app;
}
