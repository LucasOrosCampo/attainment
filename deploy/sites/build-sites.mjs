import { cp } from "node:fs/promises";
import { build } from "esbuild";

const { metafile } = await build({
  metafile: true,
  entryPoints: ["hosts/sites/index.ts"],
  bundle: true,
  format: "esm",
  platform: "browser",
  outfile: "dist/server/index.js",
});
for (const input of Object.keys(metafile.inputs)) {
  if (/(@libsql\/|libsql\/|@hono\/node-server\/|persistence\/sqlite\/|authentication\/oidc\/)/.test(input)) {
    throw new Error(`Unexpected server dependency in Sites: ${input}`);
  }
}
await cp("infrastructure/persistence/migrations", "dist/drizzle", { recursive: true });
