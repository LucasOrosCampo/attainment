import { createApi } from "@attainment/api";
import { createCategory, listCategories, type CategoryRepository } from "@attainment/core/categories";
import { resolveUser, type UserRepository, type Identity } from "@attainment/core/identity";

export type Identify = (request: Request) => Identity | null | Promise<Identity | null>;

export function composeApi(
  repositories: { users: UserRepository; categories: CategoryRepository },
  identify: Identify,
) {
  return createApi({
    identify,
    resolveUser: resolveUser(repositories.users),
    createCategory: createCategory(repositories.categories),
    listCategories: listCategories(repositories.categories),
  });
}
