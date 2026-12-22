import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { expect, test } from "vitest";
import type { CategoryDto } from "@attainment/contracts/categories";
import type { UnitCollection } from "@attainment/contracts/units";
import { applyCategoryChange } from "../web/src/lib/category-cache.ts";
import { applyUnitChange, unitKey } from "../web/src/lib/unit-cache.ts";

const category: CategoryDto = { id: "1", name: "Física", color: "blue", icon: "atom" };
const first = { id: "a", title: "Luz", description: "" };
const second = { id: "b", title: "Sonido", description: "" };
const edited = { ...first, description: "El espectro visible" };
const queryKey = unitKey(category.id);

test.each([
  { operation: "create", before: [first], change: { saved: second }, after: [first, second] },
  { operation: "edit", before: [first, second], change: { saved: edited }, after: [edited, second] },
  { operation: "delete", before: [first], change: { deletedId: first.id }, after: [] },
  { operation: "reorder", before: [first, second], change: { ordered: [second, first] }, after: [second, first] },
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
