import { changeCard, estimateReview, type Change, type Progress } from "./review.ts";
export { present, type Progress } from "./review.ts";
import { generate, supported, type AiProvider, type Exercise, type Selection } from "../ai/index.ts";
import type { DocumentRepository, DocumentScope } from "../documents/application/index.ts";

export type Draft = { front: string; back: string; page: number; quote: string };
export type Card = Draft & { id: string; document: string; version: number; suspended: boolean; progress: Progress | null };
type Batch = { documentId: string; cards: (Draft & { id: string })[] };

export interface CardRepository {
  decks(ownerId: string): Promise<{ unitId: string; categoryId: string; title: string; category: string; total: number; due: number }[]>;
  manual(scope: DocumentScope, input: { id: string; front: string; back: string }): Promise<Card | null>;
  find(scope: DocumentScope, id: string): Promise<Card | null>;
  update(scope: DocumentScope, next: Card): Promise<Card | null>;
  list(scope: DocumentScope): Promise<Card[] | null>;
  findByIds(scope: DocumentScope, ids: string[]): Promise<(Card & { documentId: string | null })[]>;
  hasDeletedIds(scope: DocumentScope, ids: string[]): Promise<boolean>;
  insert(scope: DocumentScope, documentId: string, cards: Batch["cards"]): Promise<void>;
  remove(scope: DocumentScope, id: string): Promise<boolean>;
}

export function cardActions(repo: CardRepository, documents: DocumentRepository, ai?: AiProvider) {
  return {
    list: (scope: DocumentScope) => repo.list(scope),
    remove: (scope: DocumentScope, id: string) => repo.remove(scope, id),
    decks: (ownerId: string) => repo.decks(ownerId),
    manual: (scope: DocumentScope, input: { id: string; front: string; back: string }) => repo.manual(scope, input),
    async estimate(scope: DocumentScope, id: string) {
      const card = await repo.find(scope, id);
      return card && estimateReview(card, Date.now());
    },
    async change(scope: DocumentScope, id: string, change: Change) {
      const card = await repo.find(scope, id);
      if (!card) return null;
      const next = changeCard(card, change, Date.now());
      return (next && await repo.update(scope, next)) ?? "conflict";
    },
    async preview(scope: DocumentScope, input: Selection, parse: Exercise<Draft>["parse"], signal: AbortSignal) {
      if (!ai) return null;
      return generate(documents, ai, scope, input, {
        instruction: 'Añade solo front (pregunta breve, máximo 300 caracteres) y back (respuesta, máximo 800). Cada tarjeta evalúa un único concepto.',
        key: item => item.front, parse,
      }, signal);
    },
    async save(scope: DocumentScope, { documentId, cards }: Batch) {
      const ids = cards.map(card => card.id);
      async function resolveSaved() {
        if (await repo.hasDeletedIds(scope, ids)) return "deleted" as const;
        const saved = await repo.findByIds(scope, ids);
        if (!saved.length) return null;
        const byId = new Map(saved.map(card => [card.id, card]));
        const matches: Card[] = [];
        for (const draft of cards) {
          const row = byId.get(draft.id);
          if (row?.documentId !== documentId || row.front !== draft.front || row.back !== draft.back ||
              row.page !== draft.page || row.quote !== draft.quote) return "conflict" as const;
          matches.push(row);
        }
        return matches;
      }

      const saved = await resolveSaved();
      if (saved) return saved;
      const pages = await documents.text(scope, documentId);
      // Another request may have committed the batch and deleted the document since the first read.
      if (!pages) return resolveSaved();
      if (!cards.every(card => supported(pages, card))) return "citation";
      await repo.insert(scope, documentId, cards);
      return await resolveSaved() ?? "conflict";
    },
  };
}
