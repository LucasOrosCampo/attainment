import type { OrderRequest, UnitCollection, UnitDto } from "@attainment/contracts/units";
import type { QueryClient, QueryObserverResult } from "@tanstack/react-query";

export const unitKey = (categoryId: string) => ["units", categoryId] as const;

// The QueryClient owns the queue, so navigation cannot release a pending write.
export function unitMutation(categoryId: string) {
  return { mutationKey: unitKey(categoryId), scope: { id: "units:" + categoryId } };
}

export function unitLookup(
  query: Pick<QueryObserverResult<UnitCollection>, "status" | "fetchStatus" | "isFetchedAfterMount" | "data">,
  unitId?: string,
) {
  const index = query.data?.units.findIndex(item => item.id === unitId) ?? -1;
  const unit = query.data?.units[index];
  const waitingForUnit = !!unitId && !unit;
  // A cached list can predate the requested unit. Wait for this page's read.
  if (query.fetchStatus === "fetching" && waitingForUnit) return { state: "loading" } as const;
  if (query.fetchStatus === "paused" || query.status === "error") return { state: "error", unit, index } as const;
  if (query.status === "pending" || (waitingForUnit && !query.isFetchedAfterMount)) {
    return { state: "loading" } as const;
  }
  if (waitingForUnit) return { state: "missing" } as const;
  return { state: "ready", unit, index } as const;
}

type UnitChange = { saved: UnitDto } | { deletedId: string } | { order: OrderRequest };

export async function applyUnitChange(client: QueryClient, categoryId: string, change: UnitChange) {
  const queryKey = unitKey(categoryId);
  await client.cancelQueries({ queryKey });
  client.setQueryData<UnitCollection>(queryKey, current => {
    if (!current) return current;
    if ("order" in change) {
      // Only move the existing objects. A later read may already have changed
      // their fields, membership or order while the response was in flight.
      const { expectedIds, ids } = change.order;
      if (current.units.length !== expectedIds.length ||
          current.units.some((unit, index) => unit.id !== expectedIds[index])) return current;
      const byId = new Map(current.units.map(unit => [unit.id, unit]));
      return { ...current, units: ids.map(id => byId.get(id)!) };
    }
    if ("deletedId" in change) return { ...current, units: current.units.filter(unit => unit.id !== change.deletedId) };
    const units = [...current.units];
    const index = units.findIndex(unit => unit.id === change.saved.id);
    if (index < 0) units.push(change.saved);
    else if (units[index].revision <= change.saved.revision) units[index] = change.saved;
    return { ...current, units };
  });
  void client.invalidateQueries({ queryKey });
}
