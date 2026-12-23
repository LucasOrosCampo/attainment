import type { Selection } from "@attainment/contracts/ai";
import {
  cardDto, deckDto, draft, reviewEstimate, type Batch, type CardChange, type CardDeck, type ReviewEstimate, type StudyCard,
} from "@attainment/contracts/cards";
import type { DocumentLocation } from "./document-cache";
import { request, StudyRequestError, unitUrl } from "./study-http";

export class MissingCard extends Error {}
export class CardConflict extends Error {}

export interface CardClient {
  list(location: DocumentLocation, signal: AbortSignal): Promise<StudyCard[]>;
  decks(signal: AbortSignal): Promise<CardDeck[]>;
  preview(location: DocumentLocation, selection: Selection, signal: AbortSignal): Promise<ReturnType<typeof draft.parse>[]>;
  save(location: DocumentLocation, batch: Batch): Promise<StudyCard[]>;
  remove(location: DocumentLocation, id: string): Promise<void>;
  manual(location: DocumentLocation, card: Pick<StudyCard, "id" | "front" | "back">): Promise<StudyCard[]>;
  change(location: DocumentLocation, id: string, change: CardChange): Promise<StudyCard[]>;
  estimate(location: DocumentLocation, id: string, signal: AbortSignal): Promise<ReviewEstimate>;
}

export const cardKey = ({ categoryId, unitId }: DocumentLocation) => ["cards", categoryId, unitId] as const;
const cardsUrl = (location: DocumentLocation) => unitUrl(location) + "/cards";
const rows = cardDto.array();
const drafts = draft.array();

function cardRequestFailure(error: unknown): never {
  if (error instanceof StudyRequestError) {
    if (error.status === 404) throw new MissingCard("La tarjeta ya no está disponible.");
    if (error.status === 409) throw new CardConflict("La tarjeta cambió durante el repaso.");
  }
  throw error;
}

export const httpCards: CardClient = {
  async list(location, signal) {
    return rows.parse(await request(cardsUrl(location), "GET", undefined, signal));
  },
  async decks(signal) {
    return deckDto.array().parse(await request("/api/cards", "GET", undefined, signal));
  },
  async preview(location, selection, signal) {
    return drafts.parse(await request(cardsUrl(location) + "/preview", "POST", selection, signal));
  },
  async save(location, batch) {
    return rows.parse(await request(cardsUrl(location), "POST", batch));
  },
  async remove(location, id) {
    await request(cardsUrl(location) + "/" + encodeURIComponent(id), "DELETE");
  },
  async manual(location, card) {
    return rows.parse(await request(cardsUrl(location) + "/manual", "POST", card));
  },
  async change(location, id, change) {
    const result = await request(cardsUrl(location) + "/" + encodeURIComponent(id), "POST", change)
      .catch(cardRequestFailure);
    return rows.parse(result);
  },
  async estimate(location, id, signal) {
    const result = await request(cardsUrl(location) + "/" + encodeURIComponent(id) + "/estimate", "GET", undefined, signal)
      .catch(cardRequestFailure);
    return reviewEstimate.parse(result);
  },
};
