import type { QueryClient } from "@tanstack/react-query";
import type { DocumentDto, ReadingPosition } from "@attainment/contracts/documents";
import { applyDocumentChange, documentKey, type DocumentLocation } from "./document-cache.ts";
import { readProgress, writeProgress } from "./local-progress.ts";

type Position = { page: number; status: "pending" | "failed" };
type ReadingDraft = { page: number; token: string };
type QueuedDraft = ReadingDraft & { durable: boolean };
type ReadingJob = { latest: QueuedDraft };
export type ReadingWrite = { position: ReadingPosition; conflict: boolean };
type Persist = (position: ReadingPosition) => Promise<ReadingWrite>;
type ReadingDocument = Pick<DocumentDto, "id" | "readingRevision" | "pageCount">;
const jobs = new WeakMap<QueryClient, Map<string, ReadingJob>>();
export const readingKey = (id: string) => ["document-reading", id] as const;
const storedKey = (id: string) => "attainment:reading-position:" + id;

function storedPosition(id: string): ReadingDraft | undefined {
  const value = readProgress(storedKey(id)) as Partial<ReadingDraft> | null;
  if (value && typeof value.token === "string" && typeof value.page === "number" &&
      Number.isInteger(value.page) && value.page > 0) return { token: value.token, page: value.page };
}

export function saveReadingPosition(
  cache: QueryClient, location: DocumentLocation, doc: ReadingDocument, page: number, persist: Persist,
) {
  const draft = { page, token: crypto.randomUUID() };
  const durable = writeProgress(storedKey(doc.id), draft);
  queueReadingPosition(cache, location, doc, { ...draft, durable }, persist);
}

export function resumeReadingPosition(
  cache: QueryClient, location: DocumentLocation, doc: ReadingDocument, persist: Persist,
) {
  const { id, pageCount } = doc;
  if (jobs.get(cache)?.has(id)) return;
  const draft = storedPosition(id);
  if (!draft) return;
  if (draft.page > pageCount) {
    forgetReadingPosition(id);
    return;
  }
  // Even an unchanged page needs a write to invalidate any older in-flight PATCH.
  queueReadingPosition(cache, location, doc, { ...draft, durable: true }, persist);
}

export function forgetReadingPosition(id: string) {
  writeProgress(storedKey(id), undefined);
}

function queueReadingPosition(
  cache: QueryClient, location: DocumentLocation, doc: ReadingDocument, draft: QueuedDraft, persist: Persist,
) {
  const { id } = doc;
  let queue = jobs.get(cache);
  if (!queue) {
    queue = new Map();
    jobs.set(cache, queue);
  }
  const key = readingKey(id);
  cache.setQueryData<Position>(key, { page: draft.page, status: "pending" });
  const active = queue.get(id);
  if (active) {
    active.latest = draft;
    return;
  }

  const job = { latest: draft };
  const queryKey = documentKey(location);
  const cached = cache.getQueryData<DocumentDto[]>(queryKey)?.find(document => document.id === id);
  let revision = Math.max(doc.readingRevision, cached?.readingRevision ?? 0);
  queue.set(id, job);
  void flush(queue);

  async function flush(queue: Map<string, ReadingJob>) {
    try {
      while (true) {
        // Combine rapid navigation and keep only the latest page while a PATCH is in flight.
        await new Promise(resolve => setTimeout(resolve, 200));
        const sent = job.latest;
        const isCurrent = () => !sent.durable || storedPosition(id)?.token === sent.token;
        if (!isCurrent()) break;
        try {
          const result = await persist({ lastPage: sent.page, readingRevision: revision });
          revision = result.position.readingRevision;
          await applyDocumentChange(cache, location, { id, change: result.position });
          if (job.latest !== sent) continue;
          if (!isCurrent()) break;
          if (result.conflict) continue;
          if (sent.durable) forgetReadingPosition(id);
        } catch {
          if (job.latest !== sent) continue;
          if (!isCurrent()) break;
          cache.setQueryData<Position>(key, { page: sent.page, status: "failed" });
          void cache.invalidateQueries({ queryKey, exact: true });
          return;
        }
        break;
      }
      cache.setQueryData<Position | null>(key, null);
    } finally {
      queue.delete(id);
    }
  }
}

export function pendingReadingPage(cache: QueryClient, id: string) {
  return storedPosition(id)?.page ?? cache.getQueryData<Position | null>(readingKey(id))?.page;
}

export type { Position };
