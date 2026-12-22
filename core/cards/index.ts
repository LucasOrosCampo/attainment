import { changeCard, type Change, type Progress } from "./review.ts";
export { present, type Progress } from "./review.ts";
import { generate, supported, type AiProvider, type Exercise, type Selection } from "../ai/index.ts";
import type { DocumentRepository, DocumentScope } from "../documents/application/index.ts";

export type Draft = { front: string; back: string; page: number; quote: string };
export type Card = Draft & { id: string; document: string; version: number; suspended: boolean; progress: Progress | null };
export interface CardRepository {
  decks(ownerId: string): Promise<{ unitId: string; categoryId: string; title: string; category: string; total: number; due: number }[]>;
  manual(scope: DocumentScope, input: { id: string; front: string; back: string }): Promise<Card | null>;
  find(scope: DocumentScope, id: string): Promise<Card | null>;
  update(scope: DocumentScope, next: Card): Promise<Card | null>;
  list(scope: DocumentScope): Promise<Card[] | null>;
  insert(scope: DocumentScope, documentId: string, cards: (Draft & { id: string })[]): Promise<Card[]>;
  remove(scope: DocumentScope, id: string): Promise<boolean>;
}

export function cardActions(repo: CardRepository, documents: DocumentRepository, ai?: AiProvider) {
  return {
    ...repo,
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
    async save(scope: DocumentScope, input: { documentId: string; cards: (Draft & { id: string })[] }) {
      const pages = await documents.text(scope, input.documentId);
      if (!pages) return null;
      if (!input.cards.every(card => supported(pages, card))) return "citation";
      const result = await repo.insert(scope, input.documentId, input.cards);
      return result.length === input.cards.length ? result : "conflict";
    },
  };
}
