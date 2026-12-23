import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { localAiStatus, openAiKeyRequest } from "@attainment/contracts/ai";
import { validateJson } from "./validateJson.ts";

export interface LocalAiSettings {
  status(): ReturnType<typeof localAiStatus.parse>;
  change(key: string | null): Promise<"managed" | "busy" | "storage" | null>;
}

export function localAiRoutes(settings: LocalAiSettings) {
  const app = new Hono();
  app.onError((_error, c) => c.json({ error: "storage" }, 500));
  app.get("/", c => c.json(localAiStatus.parse(settings.status())));
  app.put("/", bodyLimit({ maxSize: 2048 }), validateJson(openAiKeyRequest, "invalidKey"), async c => {
    const error = await settings.change(c.req.valid("json").key);
    if (error) return c.json({ error }, error === "storage" ? 500 : 409);
    return c.json(localAiStatus.parse(settings.status()));
  });
  app.delete("/", async c => {
    const error = await settings.change(null);
    if (error) return c.json({ error }, error === "storage" ? 500 : 409);
    return c.json(localAiStatus.parse(settings.status()));
  });
  return app;
}
