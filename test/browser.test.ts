import { build } from "esbuild";
import { expect, test } from "vitest";

test("the browser can import use cases and contracts without server dependencies", async () => {
  const { metafile } = await build({
    stdin: {
      resolveDir: process.cwd(),
      contents: `
        export * as documents from "@attainment/core/documents";
        export * as documentContracts from "@attainment/contracts/documents";
        export * as units from "@attainment/core/units";
        export * as unitContracts from "@attainment/contracts/units";
        export * from "@attainment/core/categories";
        export * from "@attainment/core/identity";
        export * from "@attainment/contracts/categories";
      `,
    },
    platform: "browser",
    format: "esm",
    bundle: true,
    write: false,
    metafile: true,
  });
  for (const input of Object.keys(metafile.inputs)) {
    expect(input).toMatch(/^(core\/|contracts\/|node_modules\/zod\/|<stdin>$)/);
  }
});
