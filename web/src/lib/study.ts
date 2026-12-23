import { useMutation, useQueryClient } from "@tanstack/react-query";

export function useStudyWrite<T extends { id: string }, Action>(
  key: readonly string[], mutationFn: (action: Action) => Promise<T[] | string>,
  options: {
    revalidate?: (action: Action) => boolean;
    accept?: (current: T, incoming: T) => boolean;
  } = {},
) {
  const cache = useQueryClient();
  const revalidate = options.revalidate ?? (() => true);
  return useMutation({
    scope: { id: JSON.stringify(key) },
    mutationKey: key,
    mutationFn,
    async onSuccess(result, action) {
      const interruptedRead = cache.getQueryState(key)?.fetchStatus === "fetching";
      await cache.cancelQueries({ queryKey: key, exact: true });
      cache.setQueryData<T[]>(key, previous => {
        if (!previous) return;
        const map = new Map(previous.map(item => [item.id, item]));
        if (typeof result === "string") map.delete(result);
        else for (const row of result) {
          const current = map.get(row.id);
          if (!current || !options.accept || options.accept(current, row)) map.set(row.id, row);
        }
        return [...map.values()];
      });
      if (interruptedRead && !revalidate(action)) void cache.invalidateQueries({ queryKey: key, exact: true });
    },
    onSettled(_result, _error, action) {
      if (revalidate(action)) void cache.invalidateQueries({ queryKey: key, exact: true });
      void cache.invalidateQueries({ queryKey: ["practice"] });
    },
  });
}
