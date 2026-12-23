import { expect, test } from "vitest";
import { createApi } from "@attainment/api";

function fixture() {
  const category = { id: crypto.randomUUID(), name: "Medicina", icon: "book", color: "teal" } as const;
  const internal = { ...category, ownerId: "private" };
  const unit = { id: crypto.randomUUID(), title: "Anatomía", description: "Corazón", revision: 0 };
  const privateUnit = { ...unit, categoryId: category.id, position: 0, ownerId: "private" };
  const api = createApi({
    resolveCurrentUser: async () => internal.ownerId,
    units: {
      list: async () => ({ category: internal, units: [privateUnit], ownerId: "private" }),
      create: async () => ({ unit: privateUnit, replayed: false }),
      update: async () => ({ unit: privateUnit, conflict: false }),
      remove: async () => false, reorder: async () => [privateUnit],
    },
    createCategory: async () => ({ category: internal }),
    updateCategory: async () => ({ category: internal }),
    deleteCategory: async () => true,
    listCategories: async () => [internal],
  });

  return { api, category, unit };
}

test("category responses omit internal fields even if a use case returns them", async () => {
  const { api, category } = fixture();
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

test("unit responses strip private fields from the collection, category and individual units", async () => {
  const { api, category, unit } = fixture();
  const base = "/api/categories/" + category.id + "/units";
  const details = { title: unit.title, description: unit.description };
  for (const [method, suffix, body, status, expected] of [
    ["GET", "", undefined, 200, { category, units: [unit] }],
    ["POST", "", details, 201, unit],
    ["PUT", "/" + unit.id, { ...details, revision: 0 }, 200, unit],
    ["PUT", "/order", { expectedIds: [unit.id], ids: [unit.id] }, 200, [unit]],
    ["POST", "", { ...details, ownerId: "private" }, 400, { error: "Invalid unit" }],
  ] as const) {
    const response = await api.request(base + suffix, {
      method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual(expected);
  }
});
