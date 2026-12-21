import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "sqlite",
  schema: "./infrastructure/persistence/schema/index.ts",
  out: "./infrastructure/persistence/migrations",
});
