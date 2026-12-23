import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { expect, test } from "vitest";
import { applyDocumentChange, documentKey } from "../web/src/lib/document-cache.ts";

const location = { categoryId: "a", unitId: "b" };
const queryKey = documentKey(location);
const doc = { id: "c", name: "Apuntes", bytes: 42, pageCount: 3, ocrPages: 1, lastPage: 1, readingRevision: 0 };

test("late upload, page and rename responses preserve independent changes", async () => {
  const cache = new QueryClient();
  cache.setQueryData(queryKey, [{ ...doc, lastPage: 2, readingRevision: 1 }]);
  await applyDocumentChange(cache, location, { created: doc });
  expect(cache.getQueryData(queryKey)).toEqual([{ ...doc, lastPage: 2, readingRevision: 1 }]);
  await applyDocumentChange(cache, location, { id: doc.id, change: { name: "Atlas" } });
  await applyDocumentChange(cache, location, { id: doc.id, change: { lastPage: 3, readingRevision: 2 } });
  await applyDocumentChange(cache, location, { id: doc.id, change: { lastPage: 2, readingRevision: 1 } });
  expect(cache.getQueryData(queryKey)).toEqual([{ ...doc, name: "Atlas", lastPage: 3, readingRevision: 2 }]);
  cache.clear();
});

test("confirmed deletion clears cached OCR and survives a failed refresh", async () => {
  const cache = new QueryClient();
  cache.setQueryData(queryKey, [doc]);
  cache.setQueryData([...queryKey, doc.id], [{ text: "private", source: "ocr" }]);
  const observer = new QueryObserver(cache, {
    queryKey, retry: false, staleTime: Infinity, queryFn: async () => { throw new Error("503"); },
  });
  const unsubscribe = observer.subscribe(() => {});
  try {
    await applyDocumentChange(cache, location, { id: doc.id });
    await expect.poll(() => observer.getCurrentResult().isRefetchError).toBe(true);
    expect(cache.getQueryData(queryKey)).toEqual([]);
    expect(cache.getQueryData([...queryKey, doc.id])).toBeUndefined();
  } finally {
    unsubscribe();
    cache.clear();
  }
});

test("a position update replaces the canceled read and retrieves concurrent metadata", async () => {
  const cache = new QueryClient();
  cache.setQueryData(queryKey, [doc]);
  let reads = 0;
  const observer = new QueryObserver(cache, {
    queryKey, retry: false,
    queryFn: async ({ signal }) => {
      if (++reads === 1) return new Promise((_, reject) => {
        signal.addEventListener("abort", () => reject(signal.reason), { once: true });
      });
      return [{ ...doc, name: "Renamed elsewhere", lastPage: 2, readingRevision: 1 }];
    },
  });
  const unsubscribe = observer.subscribe(() => {});
  try {
    await applyDocumentChange(cache, location, { id: doc.id, change: { lastPage: 2, readingRevision: 1 } });
    await expect.poll(() => cache.getQueryData(queryKey)).toEqual([
      { ...doc, name: "Renamed elsewhere", lastPage: 2, readingRevision: 1 },
    ]);
    expect(reads).toBe(2);
  } finally {
    unsubscribe();
    cache.clear();
  }
});
