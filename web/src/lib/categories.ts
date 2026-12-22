import {
  categoryDto, categoryList, type CategoryDto, type UpdateCategoryRequest,
} from "@attainment/contracts/categories";

export interface CategoryClient {
  list(signal: AbortSignal): Promise<CategoryDto[]>;
  create(details: UpdateCategoryRequest): Promise<CategoryDto>;
  update(id: string, details: UpdateCategoryRequest): Promise<CategoryDto>;
  remove(id: string): Promise<void>;
}

export class DuplicateCategory extends Error {}
export class NonEmptyCategory extends Error {}
export class MissingCategory extends Error {}

const base = "/api/categories";

async function request(path: string, init: RequestInit) {
  const response = await fetch(base + path, init);
  if (response.status === 409 && init.method === "DELETE") throw new NonEmptyCategory();
  if (response.status === 409) throw new DuplicateCategory();
  if (response.status === 404) throw new MissingCategory();
  if (!response.ok) throw new Error("Category request failed");
  return response;
}

async function save(method: "POST" | "PUT", path: string, details: UpdateCategoryRequest) {
  const response = await request(path, {
    method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(details),
  });
  return categoryDto.parse(await response.json());
}

export const httpCategories: CategoryClient = {
  async list(signal) {
    const response = await request("", { signal });
    return categoryList.parse(await response.json());
  },
  create: details => save("POST", "", details),
  update: (id, details) => save("PUT", "/" + id, details),
  async remove(id) {
    await request("/" + id, { method: "DELETE" });
  },
};
