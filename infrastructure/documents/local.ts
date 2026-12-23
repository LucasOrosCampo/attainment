import { fork } from "node:child_process";
import { mkdir, mkdtemp, open, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { extractionTimeout, finishDocumentDeletion, type DocumentRepository, type PdfStorage, type PdfTextExtractor, type PageText, type ImportError } from "@attainment/core/documents";

function analyze(file: string, temp: string, force: boolean) {
  // Parsing and OCR are CPU-intensive. A separate process also lets us stop a
  // stuck decoder and its Tesseract workers without taking down the API.
  return new Promise<PageText[] | ImportError>(resolve => {
    const worker = new URL(import.meta.url.endsWith(".ts") ? "./extract.ts" : "./extract.js", import.meta.url);
    const child = fork(worker, [file, temp, force ? "all" : "auto"], {
      execArgv: ["--max-old-space-size=512"], timeout: extractionTimeout, killSignal: "SIGKILL",
    });
    let result: PageText[] | ImportError = "failed";
    child.once("message", value => { result = value as typeof result; });
    child.once("error", () => resolve("failed"));
    child.once("close", () => resolve(result));
  });
}

const fileId = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;

export function localPdfs(directory: string) {
  const root = join(directory, "documents");
  function file(id: string) {
    if (!fileId.test(id)) throw new Error("Invalid storage key");
    return join(root, id + ".pdf");
  }
  let active = 0;
  const storage: PdfStorage = {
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
    async read(id) { return readFile(file(id)); },
    async remove(id) { await rm(file(id), { force: true }); },
  };
  const extractor: PdfTextExtractor = {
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
  };

  async function reconcile(repo: DocumentRepository) {
    for (const id of await repo.pendingCleanup(Date.now())) {
      await finishDocumentDeletion(repo, storage, id);
    }

    const files = await readdir(root, { withFileTypes: true }).catch(error => {
      if (error.code === "ENOENT") return [];
      throw error;
    });
    for (const entry of files) {
      if (!entry.isFile() || !entry.name.endsWith(".pdf")) continue;
      const id = entry.name.slice(0, -4);
      // A new upload reserves its UUID before creating a file. A file without
      // any row is safe to remove, including orphans from before migration 0004.
      if (fileId.test(id) && !await repo.hasFile(id)) {
        await storage.remove(id).catch(() => { /* Retry during the next sweep. */ });
      }
    }
  }

  return { storage, extractor, reconcile };
}
