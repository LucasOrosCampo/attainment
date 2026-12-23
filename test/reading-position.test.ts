import { QueryClient } from "@tanstack/react-query";
import type { ReadingPosition } from "@attainment/contracts/documents";
import { expect, test, vi } from "vitest";
import { documentKey } from "../web/src/lib/document-cache.ts";
import { pendingReadingPage, resumeReadingPosition, saveReadingPosition, type ReadingWrite } from "../web/src/lib/reading-position.ts";
import { browserStorage } from "./storage-fixture.ts";

const location = { categoryId: "a", unitId: "b" };
const id = "c";
const doc = { id, name: "Libro", pageCount: 6, bytes: 42, ocrPages: 0, lastPage: 1, readingRevision: 0 };
const accepted = (position: ReadingPosition): ReadingWrite => ({
  conflict: false,
  position: { ...position, readingRevision: position.readingRevision + 1 },
});

test("rapid page changes are coalesced, serialized, and available when reopening the viewer", async () => {
  vi.useFakeTimers();
  const cache = new QueryClient();
  cache.setQueryData(documentKey(location), [doc]);
  let release!: () => void;
  const response = new Promise<void>(resolve => { release = resolve; });
  const moved: number[] = [];
  async function persist(position: ReadingPosition) {
    moved.push(position.lastPage);
    if (moved.length === 1) await response;
    return accepted(position);
  }
  try {
    saveReadingPosition(cache, location, doc, 2, persist);
    saveReadingPosition(cache, location, doc, 3, persist);
    await vi.advanceTimersByTimeAsync(200);
    expect(moved).toEqual([3]);
    saveReadingPosition(cache, location, doc, 4, persist);
    saveReadingPosition(cache, location, doc, 5, persist);
    expect(pendingReadingPage(cache, id)).toBe(5);
    await vi.advanceTimersByTimeAsync(200);
    expect(moved).toEqual([3]);
    release();
    await vi.advanceTimersByTimeAsync(250);
    expect(moved).toEqual([3, 5]);
    expect(pendingReadingPage(cache, id)).toBeUndefined();
    expect(cache.getQueryData(documentKey(location))).toEqual([{ ...doc, lastPage: 5, readingRevision: 2 }]);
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
  const persist = vi.fn(async (position: ReadingPosition) => accepted(position));
  saveReadingPosition(first, location, doc, 2, persist);
  saveReadingPosition(first, location, doc, 3, persist);
  vi.clearAllTimers();
  expect(pendingReadingPage(reloaded, id)).toBe(3);
  resumeReadingPosition(reloaded, location, doc, persist);
  await vi.advanceTimersByTimeAsync(200);
  expect(persist.mock.calls).toEqual([[{ lastPage: 3, readingRevision: 0 }]]);
  expect(pendingReadingPage(reloaded, id)).toBeUndefined();
  expect(Object.keys(localStorage)).toEqual([]);
});

test.for([true, false])("a reload saves the newest page even if it matches SQLite (old PATCH arrives first: %s)", async (oldFirst, { onTestFinished }) => {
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
  let stored = { lastPage: 3, readingRevision: 5 };
  const original = { ...doc, ...stored };
  const apply = (position: ReadingPosition): ReadingWrite => {
    if (position.readingRevision !== stored.readingRevision) return { position: stored, conflict: true };
    const result = accepted(position);
    stored = result.position;
    return result;
  };
  const held = vi.fn((_position: ReadingPosition) => new Promise<ReadingWrite>(() => {}));
  saveReadingPosition(first, location, original, 2, held);
  await vi.advanceTimersByTimeAsync(200);
  expect(held).toHaveBeenCalledExactlyOnceWith({ lastPage: 2, readingRevision: 5 });
  saveReadingPosition(first, location, original, 3, held);
  const persist = vi.fn(async (position: ReadingPosition) => apply(position));
  resumeReadingPosition(reloaded, location, original, persist);
  if (oldFirst) expect(apply(held.mock.calls[0][0]).conflict).toBe(false);
  await vi.advanceTimersByTimeAsync(400);
  if (!oldFirst) expect(apply(held.mock.calls[0][0]).conflict).toBe(true);
  expect(stored).toEqual({ lastPage: 3, readingRevision: oldFirst ? 7 : 6 });
  expect(pendingReadingPage(reloaded, id)).toBeUndefined();
});
