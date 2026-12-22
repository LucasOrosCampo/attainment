import { z } from "zod";

export const modelDto = z.object({
  provider: z.enum(["ollama", "openai"]), model: z.string().min(1).max(100),
});
export const selection = z.strictObject({
  ...modelDto.shape, consent: z.boolean(), documentId: z.uuid(),
  first: z.int().positive(), last: z.int().positive(), count: z.int().min(1).max(8),
});
export const citation = { page: z.int().positive(), quote: z.string().trim().min(8).max(300) };
export type Selection = z.infer<typeof selection>;
export type Model = z.infer<typeof modelDto>;
