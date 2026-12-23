import { useMutation, useQueryClient } from "@tanstack/react-query";

export function useStudyWrite<T extends { id: string }, Action>(
  key: readonly string[], mutationFn: (action: Action) => Promise<T[] | string>,
) {
  const cache = useQueryClient();
  return useMutation({
    scope: { id: JSON.stringify(key) },
    mutationKey: key,
    mutationFn,
    async onSuccess(result) {
      await cache.cancelQueries({ queryKey: key, exact: true });
      cache.setQueryData<T[]>(key, previous => {
        if (!previous) return;
        const map = new Map(previous.map(item => [item.id, item]));
        if (typeof result === "string") map.delete(result);
        else for (const row of result) map.set(row.id, row);
        return [...map.values()];
      });
    },
    onSettled() {
      void cache.invalidateQueries({ queryKey: key });
      void cache.invalidateQueries({ queryKey: ["practice"] });
    },
  });
}
