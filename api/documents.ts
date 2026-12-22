import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { documentActions, DocumentScope } from "@attainment/core/documents";
import { documentChange, documentDto, documentName, maxBytes, pageTexts } from "@attainment/contracts/documents";
import { validateJson } from "./validateJson.ts";

const missing = { error: "Document or unit not found" };

export function documentRoutes(actions?: ReturnType<typeof documentActions>) {
  const app = new Hono<{ Variables: { ownerId: string; scope: DocumentScope } }>();
  if (!actions) {
    app.all("*", c => c.json({ error: "PDF storage not configured" }, 501));
    return app;
  }

  // Drizzle database errors can contain the entire extracted text in their parameters.
  app.onError((_error, c) => c.json({ error: "Document operation failed" }, 500));

  app.use("*", async (c, next) => {
    c.set("scope", {
      ownerId: c.get("ownerId"), categoryId: c.req.param("categoryId")!, unitId: c.req.param("unitId")!,
    });
    await next();
  });

  app.get("/", async c => {
    const docs = await actions.list(c.get("scope"));
    return docs ? c.json(documentDto.array().parse(docs)) : c.json(missing, 404);
  });

  app.post("/", bodyLimit({ maxSize: maxBytes, onError: c => c.json({ error: "limit" }, 413) }), async c => {
    if (c.req.header("content-type") !== "application/pdf") return c.json({ error: "Expected PDF" }, 415);
    const name = documentName.safeParse(c.req.query("name"));
    if (!name.success) return c.json({ error: "name" }, 400);
    const bytes = new Uint8Array(await c.req.arrayBuffer());
    const result = await actions.upload(c.get("scope"), name.data, bytes, c.req.query("ocr") === "all");
    if (!result) return c.json(missing, 404);
    if (typeof result === "string") {
      return c.json({ error: result }, result === "busy" ? 503 : result === "limit" ? 413 : 422);
    }
    return c.json(documentDto.parse(result), 201);
  });

  app.get("/:id/text", async c => {
    const pages = await actions.text(c.get("scope"), c.req.param("id"));
    return pages ? c.json(pageTexts.parse(pages)) : c.json(missing, 404);
  });

  app.get("/:id/file", async c => {
    const pdf = await actions.download(c.get("scope"), c.req.param("id"));
    if (!pdf) return c.json(missing, 404);
    const filename = pdf.info.name.replace(/\.pdf$/i, "") + ".pdf";
    const encoded = encodeURIComponent(filename).replaceAll("'", "%27");
    c.header("Content-Type", "application/pdf");
    c.header("Content-Disposition", "attachment; filename*=UTF-8''" + encoded);
    c.header("X-Content-Type-Options", "nosniff");
    return c.body(new Uint8Array(pdf.bytes));
  });

  app.patch("/:id", validateJson(documentChange, "Invalid document change"), async c => {
    const result = await actions.update(c.get("scope"), c.req.param("id"), c.req.valid("json"));
    if (result === "missing") return c.json(missing, 404);
    if (result === "invalid") return c.json({ error: "Invalid page" }, 400);
    return c.body(null, 204);
  });

  app.delete("/:id", async c => {
    if (!await actions.remove(c.get("scope"), c.req.param("id"))) return c.json(missing, 404);
    return c.body(null, 204);
  });
  return app;
}
