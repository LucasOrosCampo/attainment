import type { DocumentChange, DocumentDto } from "@attainment/contracts/documents";
import type { QueryClient } from "@tanstack/react-query";

export type DocumentLocation = { categoryId: string; unitId: string };
export const documentKey = ({ categoryId, unitId }: DocumentLocation) => ["documents", categoryId, unitId] as const;

type Confirmed = { created: DocumentDto } | { id: string; change: DocumentChange } | { id: string };

export async function applyDocumentChange(cache: QueryClient, location: DocumentLocation, action: Confirmed) {
  const key = documentKey(location);
  await cache.cancelQueries({ queryKey: key, exact: true });
  cache.setQueryData<DocumentDto[]>(key, docs => {
    if (!docs) return;
    if ("created" in action) {
      // A refetch may already have observed the INSERT before the POST returned.
      return docs.some(doc => doc.id === action.created.id) ? docs : [...docs, action.created];
    }
    if ("change" in action) {
      return docs.map(doc => doc.id === action.id ? { ...doc, ...action.change } : doc);
    }
    return docs.filter(doc => doc.id !== action.id);
  });
  if (!("created" in action) && !("change" in action)) cache.removeQueries({ queryKey: [...key, action.id] });
  if (!("change" in action && "lastPage" in action.change)) {
    void cache.invalidateQueries({ queryKey: key, exact: true });
  }
}
