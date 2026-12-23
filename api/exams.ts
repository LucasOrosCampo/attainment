import { createExam, examDto, generated, resultDto, submitExam } from "@attainment/contracts/exams";
import type { examActions } from "@attainment/core/exams";
import { studyRouter } from "./study.ts";
import { validateJson } from "./validateJson.ts";

export function examRoutes(actions: ReturnType<typeof examActions>) {
  const app = studyRouter();
  app.get("/", async c => {
    const rows = await actions.list(c.get("scope"));
    return rows ? c.json(examDto.array().parse(rows)) : c.notFound();
  });
  app.post("/", validateJson(createExam), async c => {
    const { id, selection } = c.req.valid("json");
    const exam = await actions.create(c.get("scope"), id, selection,
      raw => generated.safeParse(raw).data?.items, c.req.raw.signal);
    if (typeof exam === "string") return c.json({ error: exam }, exam === "model" ? 501 : 409);
    return c.json(examDto.parse({ ...exam, attempts: [] }), 201);
  });
  app.post("/:id/attempts", validateJson(submitExam), async c => {
    const result = await actions.submit(c.get("scope"), c.req.param("id"), c.req.valid("json"));
    if (!result) return c.notFound();
    if (typeof result === "string") return c.json({ error: result }, result === "invalid" ? 400 : 409);
    return c.json(resultDto.parse(result), 201);
  });
  app.get("/:id/attempts/:attemptId", async c => {
    const result = await actions.review(c.get("scope"), c.req.param("id"), c.req.param("attemptId"));
    return result ? c.json(resultDto.parse(result)) : c.notFound();
  });
  app.delete("/:id", async c =>
    await actions.remove(c.get("scope"), c.req.param("id")) ? c.body(null, 204) : c.notFound());
  return app;
}
