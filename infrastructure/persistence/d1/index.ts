import { drizzle } from "drizzle-orm/d1";
import { repositories } from "../repositories.ts";

export function d1Repositories(db: D1Database) {
  return repositories(drizzle(db));
}
