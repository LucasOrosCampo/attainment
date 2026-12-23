import { z } from "zod";
export { maxBytes, maxPages } from "@attainment/core/documents";

export const documentName = z.string().trim().min(1).max(180).regex(/^[^/\\\x00-\x1f\x7f]+$/u);
const page = z.number().int().positive();
export const readingPosition = z.strictObject({ lastPage: page, readingRevision: z.int().nonnegative() });
export const documentChange = z.union([
  z.strictObject({ name: documentName }),
  readingPosition,
]);
export const documentDto = z.object({
  id: z.uuid(), name: documentName, bytes: page, pageCount: page,
  deletionPending: z.boolean().optional(),
  ...readingPosition.shape, ocrPages: z.number().int().nonnegative(),
});
export const pageTexts = z.array(z.object({ source: z.enum(["pdf", "ocr"]), text: z.string() }));
export type DocumentDto = z.infer<typeof documentDto>;
export type DocumentChange = z.infer<typeof documentChange>;
export type ReadingPosition = z.infer<typeof readingPosition>;
export type PageText = z.infer<typeof pageTexts>[number];
