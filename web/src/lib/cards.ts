import type { Selection } from "@attainment/contracts/ai";
import { cardDto, draft, type Batch, type StudyCard } from "@attainment/contracts/cards";
import type { DocumentLocation } from "./document-cache";
import { request, unitUrl } from "./study-http";

export interface CardClient {
  list(location: DocumentLocation, signal: AbortSignal): Promise<StudyCard[]>;
  preview(location: DocumentLocation, selection: Selection, signal: AbortSignal): Promise<ReturnType<typeof draft.parse>[]>;
  save(location: DocumentLocation, batch: Batch): Promise<StudyCard[]>;
  remove(location: DocumentLocation, id: string): Promise<void>;
}

export const cardKey = ({ categoryId, unitId }: DocumentLocation) => ["cards", categoryId, unitId] as const;
const cardsUrl = (location: DocumentLocation) => unitUrl(location) + "/cards";
const rows = cardDto.array();
const drafts = draft.array();

export const httpCards: CardClient = {
  async list(location, signal) {
    return rows.parse(await request(cardsUrl(location), "GET", undefined, signal));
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
};
