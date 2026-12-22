import type { UnitScope } from "../../units/application/index.ts";

export const maxBytes = 50 * 1024 * 1024;
export const maxPages = 500;
export type DocumentScope = UnitScope & { unitId: string };
export type PageText = { source: "pdf" | "ocr"; text: string };
export type DocumentInfo = {
  id: string;
  name: string;
  bytes: number;
  pageCount: number;
  ocrPages: number;
  lastPage: number;
};
export type DocumentChange = { name: string } | { lastPage: number };
export type ImportError = "invalid" | "encrypted" | "limit" | "busy" | "failed";

export interface DocumentRepository {
  list(scope: DocumentScope): Promise<DocumentInfo[] | null>;
  insert(scope: DocumentScope, info: DocumentInfo, pages: PageText[]): Promise<boolean>;
  find(scope: DocumentScope, id: string): Promise<DocumentInfo | null>;
  text(scope: DocumentScope, id: string): Promise<PageText[] | null>;
  update(scope: DocumentScope, id: string, change: DocumentChange): Promise<boolean>;
  remove(scope: DocumentScope, id: string): Promise<boolean>;
}

// Only server-generated IDs reach the storage adapter. Titles are display metadata.
export interface PdfStorage {
  write(id: string, bytes: Uint8Array): Promise<void>;
  extract(id: string, forceOcr: boolean): Promise<PageText[] | ImportError>;
  read(id: string): Promise<Uint8Array>;
  remove(id: string): Promise<void>;
}

export function documentActions(repo: DocumentRepository, storage: PdfStorage) {
  return {
    list: repo.list,
    text: repo.text,
    async upload(scope: DocumentScope, name: string, bytes: Uint8Array, forceOcr: boolean) {
      if (bytes.length > maxBytes) return "limit" as const;
      if (String.fromCharCode(...bytes.subarray(0, 5)) !== "%PDF-") return "invalid" as const;
      if (!await repo.list(scope)) return null;
      const id = crypto.randomUUID();
      await storage.write(id, bytes);
      let committed = false;
      try {
        const pages = await storage.extract(id, forceOcr);
        if (typeof pages === "string") return pages;
        const info = {
          id, name, bytes: bytes.length, pageCount: pages.length, lastPage: 1,
          ocrPages: pages.filter(page => page.source === "ocr").length,
        };
        // Recheck ownership in the INSERT because extraction can take minutes.
        committed = await repo.insert(scope, info, pages);
        return committed ? info : null;
      } finally {
        if (!committed) await storage.remove(id);
      }
    },
    async download(scope: DocumentScope, id: string) {
      const info = await repo.find(scope, id);
      return info && { info, bytes: await storage.read(info.id) };
    },
    async update(scope: DocumentScope, id: string, change: DocumentChange) {
      const info = await repo.find(scope, id);
      if (!info) return "missing";
      if ("lastPage" in change && change.lastPage > info.pageCount) return "invalid";
      return await repo.update(scope, id, change) ? "ok" : "missing";
    },
    async remove(scope: DocumentScope, id: string) {
      if (!await repo.remove(scope, id)) return false;
      await storage.remove(id);
      return true;
    },
  };
}
