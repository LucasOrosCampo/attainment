import type { Category } from "../../categories/domain/category.ts";

export const maxTitleLength = 150;
export const maxDescriptionLength = 2000;
export type UnitDetails = { title: string; description: string };
export type Unit = UnitDetails & { id: string };
export type UnitCollection = { category: Category; units: Unit[] };
export type UnitScope = { ownerId: string; categoryId: string };

export interface UnitRepository {
  list(scope: UnitScope): Promise<UnitCollection | null>;
  insert(scope: UnitScope, details: UnitDetails): Promise<Unit | null>;
  update(scope: UnitScope, id: string, details: UnitDetails): Promise<Unit | null>;
  remove(scope: UnitScope, id: string): Promise<boolean>;
  reorder(scope: UnitScope, ids: string[]): Promise<Unit[] | "missing" | "conflict">;
}

function normalize(input: UnitDetails) {
  const title = input.title.trim();
  const description = input.description.trim();
  if (!title || title.length > maxTitleLength || description.length > maxDescriptionLength) return null;
  return { title, description };
}

export function unitActions(repository: UnitRepository) {
  return {
    list: (scope: UnitScope) => repository.list(scope),
    async create(scope: UnitScope, input: UnitDetails) {
      const details = normalize(input);
      if (!details) return "invalid" as const;
      return repository.insert(scope, details);
    },
    async update(scope: UnitScope, id: string, input: UnitDetails) {
      const details = normalize(input);
      if (!details) return "invalid" as const;
      return repository.update(scope, id, details);
    },
    remove: (scope: UnitScope, id: string) => repository.remove(scope, id),
    async reorder(scope: UnitScope, ids: string[]) {
      if (!ids.length || new Set(ids).size !== ids.length) return "invalid" as const;
      return repository.reorder(scope, ids);
    },
  };
}
