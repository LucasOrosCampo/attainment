import { z } from "zod";
import { citation, selection } from "../ai/index.ts";

const option = z.int().min(0).max(3);
const prompt = z.object({
  question: z.string().trim().min(1).max(400),
  options: z.array(z.string().trim().min(1).max(250)).length(4)
    .refine(items => new Set(items.map(item => item.toLowerCase().replace(/\s+/gu, " "))).size === 4),
});
const answer = z.strictObject({
  ...prompt.shape, correct: option, explanation: z.string().trim().min(1).max(800), ...citation,
});
export const generated = z.strictObject({ items: answer.array().min(1).max(8) });
export const createExam = z.strictObject({ id: z.uuid(), selection });
export const submitExam = z.strictObject({ id: z.uuid(), answers: option.array().min(1).max(8) });
const attempt = z.object({ id: z.uuid(), score: z.int().nonnegative(), submitted: z.int().positive() });
export const resultDto = attempt.extend({ answers: submitExam.shape.answers, items: generated.shape.items });
// Always project the student-facing questions, including nested fields.
export const examDto = z.object({
  id: z.uuid(), document: z.string(), created: z.int(), items: prompt.array(), attempts: attempt.array(),
});
export const indexDto = z.object({
  categoryId: z.uuid(), unitId: z.uuid(), title: z.string(), category: z.string(), total: z.int().positive(),
});
export type Exam = z.infer<typeof examDto>;
export type Result = z.infer<typeof resultDto>;
