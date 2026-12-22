import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { expect, test } from "vitest";
import type { CategoryDto } from "@attainment/contracts/categories";
import { applyCategoryChange, categoryKey } from "../web/src/lib/category-cache.ts";

const first: CategoryDto = { id: "1", name: "Física", color: "blue", icon: "atom" };
const second: CategoryDto = { id: "2", name: "Química", color: "teal", icon: "flask" };
const edited: CategoryDto = { ...second, name: "Anatomía", color: "rose", icon: "heart" };

test.each([
  { operation: "create", before: [], change: { saved: first }, after: [first] },
  { operation: "edit", before: [first, second], change: { saved: edited }, after: [edited, first] },
  { operation: "delete", before: [first, second], change: { deletedId: first.id }, after: [second] },
  { operation: "delete last", before: [first], change: { deletedId: first.id }, after: [] },
])("$operation remains visible while refreshing and after a failed GET", async ({ before, change, after }) => {
  const client = new QueryClient();
  client.setQueryData(categoryKey, before);
  let failRead!: (error: Error) => void;
  const read = new Promise<CategoryDto[]>((_, reject) => { failRead = reject; });
  const observer = new QueryObserver(client, {
    queryKey: categoryKey, queryFn: () => read, retry: false, staleTime: Infinity,
  });
  const unsubscribe = observer.subscribe(() => {});
  try {
    await applyCategoryChange(client, change);
    expect(observer.getCurrentResult()).toMatchObject({ isFetching: true, data: after });
    failRead(new Error("503"));
    await expect.poll(() => observer.getCurrentResult().isRefetchError).toBe(true);
    expect(client.getQueryData(categoryKey)).toEqual(after);
  } finally {
    unsubscribe();
    client.clear();
  }
});

test("a stale read cannot restore a deleted category", async () => {
  const client = new QueryClient();
  client.setQueryData(categoryKey, [first]);
  let finish!: (items: CategoryDto[]) => void;
  const pending = client.fetchQuery({
    queryKey: categoryKey,
    queryFn: () => new Promise<CategoryDto[]>(resolve => { finish = resolve; }),
  });
  const settled = Promise.allSettled([pending]);
  await applyCategoryChange(client, { deletedId: first.id });
  finish([first]);
  await settled;
  expect(client.getQueryData(categoryKey)).toEqual([]);
  client.clear();
});
