import type { UnitCollection, UnitDto } from "@attainment/contracts/units";
import type { QueryClient } from "@tanstack/react-query";

export const unitKey = (categoryId: string) => ["units", categoryId] as const;

type UnitChange = { saved: UnitDto } | { deletedId: string } | { ordered: UnitDto[] };

export async function applyUnitChange(client: QueryClient, categoryId: string, change: UnitChange) {
  const queryKey = unitKey(categoryId);
  await client.cancelQueries({ queryKey });
  client.setQueryData<UnitCollection>(queryKey, current => {
    if (!current) return current;
    if ("ordered" in change) return { ...current, units: change.ordered };
    if ("deletedId" in change) return { ...current, units: current.units.filter(unit => unit.id !== change.deletedId) };
    const units = [...current.units];
    const index = units.findIndex(unit => unit.id === change.saved.id);
    if (index < 0) units.push(change.saved);
    else units[index] = change.saved;
    return { ...current, units };
  });
  void client.invalidateQueries({ queryKey });
}
