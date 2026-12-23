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
export const cardDto = identified.extend({ document: z.string() }).strip();
export type StudyCard = z.infer<typeof cardDto>;
export type Batch = z.infer<typeof saveCards>;
