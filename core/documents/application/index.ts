import type { UnitScope } from "../../units/application/index.ts";

export const maxBytes = 50 * 1024 * 1024;
export const maxPages = 500;
export const extractionTimeout = 15 * 60_000;
export type DocumentScope = UnitScope & { unitId: string };
export type PageText = { source: "pdf" | "ocr"; text: string };
export type ReadingPosition = { lastPage: number; readingRevision: number };
export type DocumentInfo = ReadingPosition & {
  id: string;
  name: string;
  bytes: number;
  pageCount: number;
  ocrPages: number;
};
export type DocumentChange = { name: string } | ReadingPosition;
export type ImportError = "invalid" | "encrypted" | "limit" | "busy" | "failed";
export type DocumentStatus = "importing" | "ready" | "deleting" | "discarding";
export type DocumentReservation = Pick<DocumentInfo, "id" | "name" | "bytes"> & {
  importKey: string | null;
  fingerprint: string | null;
  expiresAt: number;
};

export interface DocumentRepository {
  list(scope: DocumentScope): Promise<(DocumentInfo & { deletionPending?: boolean })[] | null>;
  reserve(scope: DocumentScope, input: DocumentReservation): Promise<
    (DocumentInfo & { status: DocumentStatus; fingerprint: string | null }) | "importDeleted" | "keyConflict" | null
  >;
  finish(scope: DocumentScope, info: DocumentInfo, pages: PageText[]): Promise<boolean>;
  find(scope: DocumentScope, id: string): Promise<DocumentInfo | null>;
  text(scope: DocumentScope, id: string): Promise<PageText[] | null>;
  update(scope: DocumentScope, id: string, change: DocumentChange): Promise<boolean>;
  beginDelete(scope: DocumentScope, id: string): Promise<boolean>;
  discardImport(id: string): Promise<boolean>;
  finishDelete(id: string): Promise<void>;
  pendingCleanup(now: number): Promise<string[]>;
  hasFile(id: string): Promise<boolean>;
}

// Only server-generated IDs reach the storage adapter. Titles are display metadata.
export interface PdfStorage {
  write(id: string, bytes: Uint8Array): Promise<void>;
  read(id: string): Promise<Uint8Array>;
  remove(id: string): Promise<void>;
}

export interface PdfTextExtractor {
  extract(id: string, forceOcr: boolean): Promise<PageText[] | ImportError>;
}

export async function finishDocumentDeletion(repo: DocumentRepository, storage: PdfStorage, id: string) {
  try {
    await storage.remove(id);
  } catch {
    // The persistent deletion state lets the host retry when the disk is available.
    return false;
  }
  await repo.finishDelete(id);
  return true;
}

async function importFingerprint(name: string, bytes: Uint8Array, forceOcr: boolean) {
  const digest = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes));
  return JSON.stringify([name, forceOcr, Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("")]);
}

export function documentActions(repo: DocumentRepository, storage: PdfStorage, extractor: PdfTextExtractor) {
  return {
    list: repo.list,
    text: repo.text,
    async upload(scope: DocumentScope, name: string, bytes: Uint8Array, forceOcr: boolean, importKey?: string) {
      if (bytes.length > maxBytes) return "limit" as const;
      if (String.fromCharCode(...bytes.subarray(0, 5)) !== "%PDF-") return "invalid" as const;
      const id = crypto.randomUUID();
      const fingerprint = importKey ? await importFingerprint(name, bytes, forceOcr) : null;
      const reservation = await repo.reserve(scope, {
        id, name, bytes: bytes.length, importKey: importKey ?? null, fingerprint,
        expiresAt: Date.now() + extractionTimeout + 60_000,
      });
      if (!reservation) return null;
      if (typeof reservation === "string") return reservation;
      if (reservation.id !== id) {
        if (reservation.fingerprint !== fingerprint) return "keyConflict" as const;
        if (reservation.status === "ready") return { info: reservation, replayed: true };
        if (reservation.status === "deleting") return "importDeleted" as const;
        return "importPending" as const;
      }

      let committed = false;
      try {
        await storage.write(id, bytes);
        const pages = await extractor.extract(id, forceOcr);
        if (typeof pages === "string") return pages;
        const info = {
          id, name, bytes: bytes.length, pageCount: pages.length, lastPage: 1, readingRevision: 0,
          ocrPages: pages.filter(page => page.source === "ocr").length,
        };
        committed = await repo.finish(scope, info, pages);
        return committed ? { info, replayed: false } : "failed" as const;
      } finally {
        // Only a reservation that never became a readable document may be discarded here.
        if (!committed && await repo.discardImport(id)) await finishDocumentDeletion(repo, storage, id);
      }
    },
    async download(scope: DocumentScope, id: string) {
      const info = await repo.find(scope, id);
      return info && { info, bytes: await storage.read(info.id) };
    },
    async update(scope: DocumentScope, id: string, change: DocumentChange) {
      if ("name" in change) return await repo.update(scope, id, change) ? "ok" : "missing";
      const info = await repo.find(scope, id);
      if (!info) return "missing";
      if (change.lastPage > info.pageCount) return "invalid";
      if (await repo.update(scope, id, change)) return "ok";
      const current = await repo.find(scope, id);
      if (!current) return "missing";
      return { lastPage: current.lastPage, readingRevision: current.readingRevision };
    },
    async remove(scope: DocumentScope, id: string) {
      if (!await repo.beginDelete(scope, id)) return "missing";
      return await finishDocumentDeletion(repo, storage, id) ? "removed" : "pending";
    },
  };
}
