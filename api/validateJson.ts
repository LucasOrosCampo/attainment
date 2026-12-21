import { zValidator } from "@hono/zod-validator";
import type { Next } from "hono";
import { HTTPException } from "hono/http-exception";
import type { ZodType } from "zod";

export function validateJson<T extends ZodType>(schema: T, message = "Invalid JSON") {
  const validate = zValidator("json", schema, (result, c) => {
    if (!result.success) return c.json({ error: message }, 400);
  });

  return async (c: Parameters<typeof validate>[0], next: Next) => {
    const mediaType = c.req.header("Content-Type")?.split(";")[0].trim();
    if (mediaType !== "application/json") return c.json({ error: "Expected JSON" }, 415);

    try {
      return await validate(c, next);
    } catch (error) {
      // Hono rejects malformed JSON before the Zod hook runs.
      if (error instanceof HTTPException && error.status === 400) {
        return c.json({ error: message }, 400);
      }
      throw error;
    }
  };
}
