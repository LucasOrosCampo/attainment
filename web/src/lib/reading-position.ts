import type { QueryClient } from "@tanstack/react-query";
import { applyDocumentChange, documentKey, type DocumentLocation } from "./document-cache.ts";
import { readProgress, writeProgress } from "./local-progress.ts";

type Position = { page: number; status: "pending" | "failed" };
type ReadingDraft = { page: number; token: string };
type ReadingJob = { latest: ReadingDraft };
const jobs = new WeakMap<QueryClient, Map<string, ReadingJob>>();
export const readingKey = (id: string) => ["document-reading", id] as const;
const storedKey = (id: string) => "attainment:reading-position:" + id;

function storedPosition(id: string): ReadingDraft | undefined {
  const value = readProgress(storedKey(id)) as Partial<ReadingDraft> | null;
  if (value && typeof value.token === "string" && typeof value.page === "number" &&
      Number.isInteger(value.page) && value.page > 0) return { token: value.token, page: value.page };
}

export function saveReadingPosition(
  cache: QueryClient, location: DocumentLocation, id: string, page: number,
  persist: (page: number) => Promise<void>,
) {
  const draft = { page, token: crypto.randomUUID() };
  writeProgress(storedKey(id), draft);
  queueReadingPosition(cache, location, id, draft, persist);
}

export function resumeReadingPosition(
  cache: QueryClient, location: DocumentLocation, id: string, lastPage: number, pageCount: number,
  persist: (page: number) => Promise<void>,
) {
  if (jobs.get(cache)?.has(id)) return;
  const draft = storedPosition(id);
  if (!draft) return;
  if (draft.page > pageCount || draft.page === lastPage) {
    forgetReadingPosition(id);
    return;
  }
  queueReadingPosition(cache, location, id, draft, persist);
}

export function forgetReadingPosition(id: string) {
  writeProgress(storedKey(id), undefined);
}

function queueReadingPosition(
  cache: QueryClient, location: DocumentLocation, id: string, draft: ReadingDraft,
  persist: (page: number) => Promise<void>,
) {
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
  queue.set(id, job);
  void flush(queue);

  async function flush(queue: Map<string, ReadingJob>) {
    try {
      while (true) {
        // Combine rapid navigation and keep only the latest page while a PATCH is in flight.
        await new Promise(resolve => setTimeout(resolve, 200));
        const sent = job.latest;
        try {
          await persist(sent.page);
          if (storedPosition(id)?.token === sent.token) forgetReadingPosition(id);
          await applyDocumentChange(cache, location, { id, change: { lastPage: sent.page } });
          if (job.latest !== sent) continue;
          cache.setQueryData<Position | null>(key, null);
        } catch {
          if (job.latest !== sent) continue;
          cache.setQueryData<Position>(key, { page: sent.page, status: "failed" });
          void cache.invalidateQueries({ queryKey: documentKey(location), exact: true });
        }
        break;
      }
    } finally {
      queue.delete(id);
    }
  }
}

export function pendingReadingPage(cache: QueryClient, id: string) {
  return storedPosition(id)?.page ?? cache.getQueryData<Position | null>(readingKey(id))?.page;
}

export type { Position };
