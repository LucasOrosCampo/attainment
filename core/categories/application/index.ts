import { categoryDetails, type Category, type CategoryDetails } from "../domain/category.ts";

export { categoryColors, categoryIcons, type Category, type CategoryDetails } from "../domain/category.ts";

export interface CategoryRepository {
  /** A name conflict is scoped to the current owner. */
  insert(ownerId: string, details: CategoryDetails): Promise<Category | null>;
  update(ownerId: string, id: string, details: CategoryDetails): Promise<Category | "duplicate" | "missing">;
  remove(ownerId: string, id: string): Promise<boolean | "notEmpty">;
  listByName(ownerId: string): Promise<Category[]>;
}

export function createCategory(repository: Pick<CategoryRepository, "insert">) {
  return async (ownerId: string, input: CategoryDetails) => {
    const details = categoryDetails(input);
    if (!details) return { error: "invalid" } as const;
    const category = await repository.insert(ownerId, details);
    if (!category) return { error: "duplicate" } as const;
    return { category } as const;
  };
}

export function updateCategory(repository: Pick<CategoryRepository, "update">) {
  return async (ownerId: string, id: string, input: CategoryDetails) => {
    const details = categoryDetails(input);
    if (!details) return { error: "invalid" } as const;
    const result = await repository.update(ownerId, id, details);
    if (typeof result === "string") return { error: result } as const;
    return { category: result } as const;
  };
}

export function deleteCategory(repository: Pick<CategoryRepository, "remove">) {
  return (ownerId: string, id: string) => repository.remove(ownerId, id);
}

export function listCategories(repository: Pick<CategoryRepository, "listByName">) {
  return (ownerId: string) => repository.listByName(ownerId);
}
