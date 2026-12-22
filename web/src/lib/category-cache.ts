import type { CategoryDto } from "@attainment/contracts/categories";
import type { QueryClient } from "@tanstack/react-query";

export const categoryKey = ["categories"] as const;

type CategoryChange = { saved: CategoryDto } | { deletedId: string };

export async function applyCategoryChange(client: QueryClient, change: CategoryChange) {
  // A read started before the write must not overwrite its confirmed result.
  await client.cancelQueries({ queryKey: categoryKey });
  client.setQueryData<CategoryDto[]>(categoryKey, (items = []) => {
    if ("deletedId" in change) return items.filter(item => item.id !== change.deletedId);
    const { saved } = change;
    const updated = items.filter(item => item.id !== saved.id);
    updated.push(saved);
    return updated.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  });
  // Closing the editor never depends on the availability of the list endpoint.
  void client.invalidateQueries({ queryKey: categoryKey });
}
