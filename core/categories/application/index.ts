import { categoryName, type Category } from "../domain/category.ts";

export interface CategoryRepository {
  /** Return null on a name conflict within this owner. */
  insert(ownerId: string, name: string): Promise<Category | null>;
  listByName(ownerId: string): Promise<Category[]>;
}

export function createCategory(repository: Pick<CategoryRepository, "insert">) {
  return async (ownerId: string, input: string) => {
    const name = categoryName(input);
    if (!name) return { error: "invalid" } as const;
    const category = await repository.insert(ownerId, name);
    if (!category) return { error: "duplicate" } as const;
    return { category } as const;
  };
}

export function listCategories(repository: Pick<CategoryRepository, "listByName">) {
  return (ownerId: string) => repository.listByName(ownerId);
}
