import { expect, test } from "vitest";
import { createApi } from "@attainment/api";

test("category responses omit internal fields even if a use case returns them", async () => {
  const category = { id: crypto.randomUUID(), name: "Medicina", icon: "book", color: "teal" } as const;
  const internal = { ...category, ownerId: "private" };
  const api = createApi({
    resolveCurrentUser: async () => internal.ownerId,
    units: {
      list: async () => null, create: async () => null, update: async () => null,
      remove: async () => false, reorder: async () => "missing",
    },
    createCategory: async () => ({ category: internal }),
    updateCategory: async () => ({ category: internal }),
    deleteCategory: async () => true,
    listCategories: async () => [internal],
  });

  const created = await api.request("/api/categories", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: category.name }),
  });
  expect(created.status).toBe(201);
  expect(await created.json()).toEqual(category);
  const listed = await api.request("/api/categories");
  expect(await listed.json()).toEqual([category]);
});
