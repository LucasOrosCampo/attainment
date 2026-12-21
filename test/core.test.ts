import { expect, test, vi } from "vitest";
import { createCategory, updateCategory, listCategories, type CategoryDetails } from "@attainment/core/categories";
import { resolveUser } from "@attainment/core/identity";

const style = { color: "teal", icon: "book" } as const;

test("creation enforces trimmed names without HTTP validation", async () => {
  const insert = vi.fn(async (_owner: string, details: CategoryDetails) => ({ id: "1", ...details }));
  const create = createCategory({ insert });
  for (const invalid of ["", "  ", "a".repeat(101)]) {
    expect(await create("owner", { name: invalid, ...style })).toEqual({ error: "invalid" });
  }
  expect(insert).not.toHaveBeenCalled();
  const name = "a".repeat(100);
  expect(await create("owner", { name: " " + name + " ", ...style })).toEqual({ category: { id: "1", name, ...style } });
  expect(insert).toHaveBeenCalledWith("owner", { name, ...style });
});

test("creation reports a conflict for a duplicate name", async () => {
  const create = createCategory({ insert: async () => null });
  expect(await create("owner", { name: "Math", ...style })).toEqual({ error: "duplicate" });
});

test("listing requests the owner's ordered categories", async () => {
  const rows = [{ id: "2", name: "A", ...style }, { id: "1", name: "B", ...style }];
  const listByName = vi.fn(async () => rows);
  expect(await listCategories({ listByName })("owner")).toEqual(rows);
  expect(listByName).toHaveBeenCalledWith("owner");
});

test("resolution reads the persisted ID after insertion and reuses it", async () => {
  const identity = { provider: "local", subject: "owner" };
  const findId = vi.fn().mockResolvedValueOnce(undefined).mockResolvedValue("id");
  const insertIfAbsent = vi.fn();
  const resolve = resolveUser({ findId, insertIfAbsent });
  expect(await resolve(identity)).toBe("id");
  expect(await resolve(identity)).toBe("id");
  expect(insertIfAbsent).toHaveBeenCalledExactlyOnceWith(identity);
});

test("updates validate category details before writing", async () => {
  const update = vi.fn(async () => "missing" as const);
  const edit = updateCategory({ update });
  expect(await edit("owner", "id", { name: " ", ...style })).toEqual({ error: "invalid" });
  expect(update).not.toHaveBeenCalled();
  expect(await edit("owner", "id", { name: " A ", ...style })).toEqual({ error: "missing" });
  expect(update).toHaveBeenCalledWith("owner", "id", { name: "A", ...style });
});
