import { and, eq } from "drizzle-orm";
import type { BaseSQLiteDatabase } from "drizzle-orm/sqlite-core";
import { Hono } from "hono";
import { z } from "zod";
import { categories, users } from "./schema.ts";

export type Identity = { provider: string; subject: string };
type Database = BaseSQLiteDatabase<"async", unknown>;
type Identify = (request: Request) => Identity | null | Promise<Identity | null>;

const newCategory = z.object({ name: z.string().trim().min(1).max(100) }).strict();
const publicFields = { id: categories.id, name: categories.name };

export function createApi(db: Database, identify: Identify) {
  const app = new Hono<{ Variables: { ownerId: string } }>();

  app.use("/api/*", async (c, next) => {
    c.header("Cache-Control", "private, no-store");
    const identity = await identify(c.req.raw);
    if (!identity) return c.json({ error: "Unauthorized" }, 401);

    const findUser = () => db.select({ id: users.id }).from(users)
      .where(and(eq(users.provider, identity.provider), eq(users.subject, identity.subject))).get();

    let user = await findUser();
    if (!user) {
      // Concurrent first requests must resolve to the same internal owner.
      await db.insert(users).values({ id: crypto.randomUUID(), ...identity })
        .onConflictDoNothing({ target: [users.provider, users.subject] });
      user = await findUser();
      if (!user) throw new Error("Cannot resolve user");
    }
    c.set("ownerId", user.id);
    await next();
  });

  app.get("/api/categories", async c => {
    const rows = await db.select(publicFields).from(categories)
      .where(eq(categories.ownerId, c.get("ownerId"))).orderBy(categories.name);
    return c.json(rows);
  });

  app.post("/api/categories", async c => {
    if (c.req.header("content-type")?.split(";")[0].trim() !== "application/json") {
      return c.json({ error: "Expected JSON" }, 415);
    }
    const input = newCategory.safeParse(await c.req.json().catch(() => null));
    if (!input.success) return c.json({ error: "Invalid category" }, 400);

    const [row] = await db.insert(categories).values({
      id: crypto.randomUUID(), ownerId: c.get("ownerId"), name: input.data.name,
    }).onConflictDoNothing({ target: [categories.ownerId, categories.name] }).returning(publicFields);
    return row ? c.json(row, 201) : c.json({ error: "Duplicate category" }, 409);
  });
  return app;
}
