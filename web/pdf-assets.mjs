import { cpSync } from "node:fs";

// Keep PDF.js decoders, CMaps and fonts available on the same origin, offline.
const root = new URL("../", import.meta.resolve("pdfjs-dist"));
for (const name of ["cmaps", "standard_fonts", "wasm", "iccs"]) {
  cpSync(new URL(name, root), new URL("./public/assets/pdfjs/" + name, import.meta.url), { recursive: true });
}
