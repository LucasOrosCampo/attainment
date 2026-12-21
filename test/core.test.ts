import { expect, test, vi } from "vitest";
import { createCategory, listCategories } from "@attainment/core/categories";
import { resolveUser } from "@attainment/core/identity";

test("creation enforces trimmed names without HTTP validation", async () => {
  const insert = vi.fn(async (_owner: string, name: string) => ({ id: "1", name }));
  const create = createCategory({ insert });
  for (const invalid of ["", "  ", "a".repeat(101)]) {
    expect(await create("owner", invalid)).toEqual({ error: "invalid" });
  }
  expect(insert).not.toHaveBeenCalled();
  const name = "a".repeat(100);
  expect(await create("owner", " " + name + " ")).toEqual({ category: { id: "1", name } });
  expect(insert).toHaveBeenCalledWith("owner", name);
});

test("creation reports a conflict for a duplicate name", async () => {
  const create = createCategory({ insert: async () => null });
  expect(await create("owner", "Math")).toEqual({ error: "duplicate" });
});

test("listing requests the owner's ordered categories", async () => {
  const rows = [{ id: "2", name: "A" }, { id: "1", name: "B" }];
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
