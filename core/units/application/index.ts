import type { Category } from "../../categories/domain/category.ts";

export const maxTitleLength = 150;
export const maxDescriptionLength = 2000;
export type UnitDetails = { title: string; description: string };
export type Unit = UnitDetails & { id: string; revision: number };
export type UnitCollection = { category: Category; units: Unit[] };
export type UnitOrder = { expectedIds: string[]; ids: string[] };
export type UnitScope = { ownerId: string; categoryId: string };

export interface UnitRepository {
  list(scope: UnitScope): Promise<UnitCollection | null>;
  insert(scope: UnitScope, details: UnitDetails, id?: string): Promise<
    { unit: Unit; replayed: boolean } | "conflict" | "deleted" | null
  >;
  update(scope: UnitScope, id: string, details: UnitDetails, revision: number): Promise<
    { unit: Unit; conflict: boolean } | null
  >;
  remove(scope: UnitScope, id: string): Promise<boolean | "notEmpty">;
  reorder(scope: UnitScope, order: UnitOrder): Promise<Unit[] | "missing" | "conflict">;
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
    async create(scope: UnitScope, input: UnitDetails, id?: string) {
      const details = normalize(input);
      if (!details) return "invalid" as const;
      return repository.insert(scope, details, id);
    },
    async update(scope: UnitScope, id: string, input: UnitDetails & { revision: number }) {
      const details = normalize(input);
      if (!details) return "invalid" as const;
      return repository.update(scope, id, details, input.revision);
    },
    remove: (scope: UnitScope, id: string) => repository.remove(scope, id),
    async reorder(scope: UnitScope, order: UnitOrder) {
      const { ids, expectedIds } = order;
      const expected = new Set(expectedIds);
      if (!ids.length || ids.length !== expectedIds.length || expected.size !== ids.length) return "invalid" as const;
      for (const id of ids) {
        if (!expected.delete(id)) return "invalid" as const;
      }
      return repository.reorder(scope, order);
    },
  };
}
