import { createApi } from "@attainment/api";
import { createCategory, deleteCategory, updateCategory, listCategories, type CategoryRepository } from "@attainment/core/categories";
import { resolveUser, type UserRepository, type Identity } from "@attainment/core/identity";

export type Identify = (request: Request) => Identity | null | Promise<Identity | null>;

export function composeApi(
  repositories: { users: UserRepository; categories: CategoryRepository },
  identify: Identify,
) {
  const resolveIdentity = resolveUser(repositories.users);
  return createApi({
    async resolveCurrentUser(request) {
      const identity = await identify(request);
      return identity ? resolveIdentity(identity) : null;
    },
    createCategory: createCategory(repositories.categories),
    updateCategory: updateCategory(repositories.categories),
    deleteCategory: deleteCategory(repositories.categories),
    listCategories: listCategories(repositories.categories),
  });
}
