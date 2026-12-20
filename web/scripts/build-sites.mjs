import { cp } from "node:fs/promises";
import { build } from "esbuild";

await build({
  entryPoints: ["src/sites.ts"],
  bundle: true,
  format: "esm",
  platform: "browser",
  outfile: "dist/server/index.js",
});
await cp("drizzle", "dist/drizzle", { recursive: true });
