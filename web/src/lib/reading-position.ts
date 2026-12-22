import type { QueryClient } from "@tanstack/react-query";
import { applyDocumentChange, documentKey, type DocumentLocation } from "./document-cache.ts";

type Position = { page: number; status: "pending" | "failed" };
type ReadingJob = { latest: Position };
const jobs = new WeakMap<QueryClient, Map<string, ReadingJob>>();
export const readingKey = (id: string) => ["document-reading", id] as const;

export function saveReadingPosition(
  cache: QueryClient, location: DocumentLocation, id: string, page: number,
  persist: (page: number) => Promise<void>,
) {
  let queue = jobs.get(cache);
  if (!queue) {
    queue = new Map();
    jobs.set(cache, queue);
  }
  const key = readingKey(id);
  const position: Position = { page, status: "pending" };
  cache.setQueryData(key, position);
  const active = queue.get(id);
  if (active) {
    active.latest = position;
    return;
  }

  const job = { latest: position };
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
          await applyDocumentChange(cache, location, { id, change: { lastPage: sent.page } });
          if (job.latest !== sent) continue;
          cache.setQueryData<Position | null>(key, null);
        } catch {
          if (job.latest !== sent) continue;
          cache.setQueryData<Position>(key, { ...sent, status: "failed" });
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
  return cache.getQueryData<Position | null>(readingKey(id))?.page;
}

export type { Position };
