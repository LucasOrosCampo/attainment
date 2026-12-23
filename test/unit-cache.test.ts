import { MutationObserver, QueryClient, QueryObserver } from "@tanstack/react-query";
import { expect, test } from "vitest";
import type { CategoryDto } from "@attainment/contracts/categories";
import type { UnitCollection } from "@attainment/contracts/units";
import { applyCategoryChange } from "../web/src/lib/category-cache.ts";
import { applyUnitChange, unitKey, unitLookup, unitMutation } from "../web/src/lib/unit-cache.ts";

const category: CategoryDto = { id: "1", name: "Física", color: "blue", icon: "atom" };
const first = { id: "a", title: "Luz", description: "", revision: 0 };
const second = { id: "b", title: "Sonido", description: "", revision: 0 };
const edited = { ...first, description: "El espectro visible", revision: 1 };
const queryKey = unitKey(category.id);
const order = { expectedIds: [first.id, second.id], ids: [second.id, first.id] };

test.each([
  { operation: "create", before: [first], change: { saved: second }, after: [first, second] },
  { operation: "edit", before: [first, second], change: { saved: edited }, after: [edited, second] },
  { operation: "late replay after edit", before: [edited, second], change: { saved: first }, after: [edited, second] },
  { operation: "delete", before: [first], change: { deletedId: first.id }, after: [] },
  { operation: "reorder after edit", before: [edited, second], change: { order }, after: [second, edited] },
  { operation: "late reorder after delete", before: [second], change: { order }, after: [second] },
])("unit $operation is visible before a refresh finishes and survives a failed read", async ({ before, change, after }) => {
  const client = new QueryClient();
  client.setQueryData(queryKey, { category, units: before });
  let failRead!: (error: Error) => void;
  const read = new Promise<UnitCollection>((_, reject) => { failRead = reject; });
  const observer = new QueryObserver(client, {
    queryKey, queryFn: () => read, retry: false, staleTime: Infinity,
  });
  const unsubscribe = observer.subscribe(() => {});
  try {
    await applyUnitChange(client, category.id, change);
    expect(observer.getCurrentResult()).toMatchObject({ isFetching: true, data: { category, units: after } });
    failRead(new Error("503"));
    await expect.poll(() => observer.getCurrentResult().isRefetchError).toBe(true);
    expect(client.getQueryData(queryKey)).toEqual({ category, units: after });
  } finally {
    unsubscribe();
    client.clear();
  }
});

test("category edits and deletion update the cached unit page", async () => {
  const client = new QueryClient();
  client.setQueryData(queryKey, { category, units: [] });
  const saved = { ...category, name: "Óptica" };
  await applyCategoryChange(client, { saved });
  expect(client.getQueryData(queryKey)).toEqual({ category: saved, units: [] });
  await applyCategoryChange(client, { deletedId: category.id });
  expect(client.getQueryData(queryKey)).toBeUndefined();
  client.clear();
});

test("writes stay serialized across unmounts without blocking other categories", async () => {
  const client = new QueryClient();
  client.setQueryData(queryKey, { category, units: [first, second] });
  const calls: string[] = [];
  let release!: () => void;
  const response = new Promise<void>(resolve => { release = resolve; });
  const move = new MutationObserver(client, {
    ...unitMutation(category.id),
    mutationFn: async () => { calls.push("move"); await response; },
    onSuccess: () => applyUnitChange(client, category.id, { order }),
  });
  const unsubscribe = move.subscribe(() => {});
  const moving = move.mutate();
  await expect.poll(() => calls).toEqual(["move"]);
  unsubscribe();
  expect(client.isMutating({ mutationKey: queryKey })).toBe(1);

  const edit = new MutationObserver(client, {
    ...unitMutation(category.id),
    mutationFn: async () => { calls.push("edit"); },
    onSuccess: () => applyUnitChange(client, category.id, { saved: edited }),
  });
  const editing = edit.mutate();
  const other = new MutationObserver(client, {
    ...unitMutation("other"),
    mutationFn: async () => { calls.push("other"); },
  });
  await other.mutate();
  expect(calls).toEqual(["move", "other"]);
  expect(edit.getCurrentResult().isPaused).toBe(true);
  release();
  await Promise.all([moving, editing]);
  expect(calls).toEqual(["move", "other", "edit"]);
  expect(client.getQueryData(queryKey)).toEqual({ category, units: [second, edited] });
  client.clear();
});

test.each([true, false])("a stale list needs a successful refresh to confirm absence (exists = %s)", async exists => {
  const client = new QueryClient();
  client.setQueryData(queryKey, { category, units: [first] });
  let rejectRead!: (error: Error) => void;
  const read = new Promise<UnitCollection>((_, reject) => { rejectRead = reject; });
  let failed = false;
  const observer = new QueryObserver(client, {
    queryKey, retry: false,
    queryFn: async () => failed ? { category, units: exists ? [first, second] : [first] } : read,
  });
  const lookup = () => unitLookup(observer.getCurrentResult(), second.id);
  expect(lookup().state).toBe("loading");
  const unsubscribe = observer.subscribe(() => {});
  try {
    expect(lookup().state).toBe("loading");
    rejectRead(new Error("503"));
    await expect.poll(() => lookup().state).toBe("error");
    failed = true;
    await observer.refetch();
    expect(lookup().state).toBe(exists ? "ready" : "missing");
    if (exists) expect(lookup().unit).toEqual(second);
  } finally {
    unsubscribe();
    client.clear();
  }
});
