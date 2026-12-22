import { fork } from "node:child_process";
import { mkdir, mkdtemp, open, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { PdfStorage, PageText, ImportError } from "@attainment/core/documents";

function analyze(file: string, temp: string, force: boolean) {
  // Parsing and OCR are CPU-intensive. A separate process also lets us stop a
  // stuck decoder and its Tesseract workers without taking down the API.
  return new Promise<PageText[] | ImportError>(resolve => {
    const child = fork(new URL("./extract.ts", import.meta.url), [file, temp, force ? "all" : "auto"], {
      execArgv: ["--max-old-space-size=512"], timeout: 15 * 60_000, killSignal: "SIGKILL",
    });
    let result: PageText[] | ImportError = "failed";
    child.once("message", value => { result = value as typeof result; });
    child.once("error", () => resolve("failed"));
    child.once("close", () => resolve(result));
  });
}

export function localPdfs(directory: string): PdfStorage {
  const root = join(directory, "documents");
  function file(id: string) {
    if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error("Invalid storage key");
    return join(root, id + ".pdf");
  }
  let active = 0;
  return {
    async write(id, bytes) {
      await mkdir(root, { recursive: true, mode: 0o700 });
      const target = file(id);
      const handle = await open(target, "wx", 0o600);
      try {
        try {
          await handle.writeFile(bytes);
        } finally {
          await handle.close();
        }
      } catch (error) {
        await rm(target, { force: true });
        throw error;
      }
    },
    async extract(id, force) {
      if (active >= 2) return "busy";
      active++;
      try {
        const temp = await mkdtemp(join(tmpdir(), "attainment-ocr-"));
        try {
          return await analyze(file(id), temp, force);
        } finally {
          await rm(temp, { recursive: true, force: true });
        }
      } finally {
        active--;
      }
    },
    async read(id) { return readFile(file(id)); },
    async remove(id) { await rm(file(id), { force: true }); },
  };
}
