import { QueryClient } from "@tanstack/react-query";
import { expect, test, vi } from "vitest";
import { documentKey } from "../web/src/lib/document-cache.ts";
import { pendingReadingPage, resumeReadingPosition, saveReadingPosition } from "../web/src/lib/reading-position.ts";
import { browserStorage } from "./storage-fixture.ts";

test("rapid page changes are coalesced, serialized, and available when reopening the viewer", async () => {
  vi.useFakeTimers();
  const cache = new QueryClient();
  const location = { categoryId: "a", unitId: "b" };
  const id = "c";
  const doc = { id, name: "Libro", pageCount: 6, bytes: 42, ocrPages: 0, lastPage: 1 };
  cache.setQueryData(documentKey(location), [doc]);
  let release!: () => void;
  const response = new Promise<void>(resolve => { release = resolve; });
  const moved: number[] = [];
  async function persist(page: number) {
    moved.push(page);
    if (moved.length === 1) await response;
  }
  try {
    saveReadingPosition(cache, location, id, 2, persist);
    saveReadingPosition(cache, location, id, 3, persist);
    await vi.advanceTimersByTimeAsync(200);
    expect(moved).toEqual([3]);
    saveReadingPosition(cache, location, id, 4, persist);
    saveReadingPosition(cache, location, id, 5, persist);
    expect(pendingReadingPage(cache, id)).toBe(5);
    await vi.advanceTimersByTimeAsync(200);
    expect(moved).toEqual([3]);
    release();
    await vi.advanceTimersByTimeAsync(250);
    expect(moved).toEqual([3, 5]);
    expect(pendingReadingPage(cache, id)).toBeUndefined();
    expect(cache.getQueryData(documentKey(location))).toEqual([{ ...doc, lastPage: 5 }]);
  } finally {
    vi.useRealTimers();
    cache.clear();
  }
});

test("reloading before the debounce resumes the last position and clears it after a successful PATCH", async ({ onTestFinished }) => {
  vi.useFakeTimers();
  vi.stubGlobal("localStorage", browserStorage());
  const first = new QueryClient();
  const reloaded = new QueryClient();
  onTestFinished(() => {
    first.clear();
    reloaded.clear();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const location = { categoryId: "a", unitId: "b" };
  const id = "c";
  const persist = vi.fn(async (_page: number) => {});
  saveReadingPosition(first, location, id, 2, persist);
  saveReadingPosition(first, location, id, 3, persist);
  vi.clearAllTimers();
  expect(pendingReadingPage(reloaded, id)).toBe(3);
  resumeReadingPosition(reloaded, location, id, 1, 6, persist);
  await vi.advanceTimersByTimeAsync(200);
  expect(persist.mock.calls).toEqual([[3]]);
  expect(pendingReadingPage(reloaded, id)).toBeUndefined();
  expect(Object.keys(localStorage)).toEqual([]);
});
