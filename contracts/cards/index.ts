import { z } from "zod";
import { citation } from "../ai/index.ts";

export const content = {
  front: z.string().trim().min(1).max(300), back: z.string().trim().min(1).max(800),
};
export const draft = z.strictObject({ ...content, ...citation });
export const preview = z.strictObject({ items: draft.array().min(1).max(8) });
const identified = draft.extend({ id: z.uuid() });
export const saveCards = z.strictObject({
  documentId: z.uuid(), cards: identified.array().min(1).max(8)
    .refine(rows => new Set(rows.map(row => row.id)).size === rows.length),
});
const version = z.int().nonnegative();
export const manual = z.strictObject({ ...content, id: z.uuid() });
export const changeCard = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("grade"), version, grade: z.literal([1, 2, 3, 4]) }),
  z.strictObject({ action: z.literal("edit"), version, ...content }),
  z.strictObject({ action: z.enum(["suspend", "resume", "undo", "reset"]), version }),
]);
export const deckDto = z.object({
  unitId: z.uuid(), categoryId: z.uuid(), category: z.string(), title: z.string(), total: version, due: version,
});
export const cardDto = manual.extend({
  document: z.string(), page: version, quote: z.string(), version, suspended: z.boolean(),
  due: version, reviews: version, lapses: version, undo: z.boolean(),
}).strip();
export const reviewEstimate = z.object({
  card: cardDto,
  intervals: z.tuple([version, version, version, version]).nullable(),
});
export type StudyCard = z.infer<typeof cardDto>;
export type CardDeck = z.infer<typeof deckDto>;
export type ReviewEstimate = z.infer<typeof reviewEstimate>;
export type CardChange = z.infer<typeof changeCard>;
export type Batch = z.infer<typeof saveCards>;
