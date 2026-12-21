import { z } from "zod";

const name = z.string().trim().min(1).max(100);
export const createCategoryRequest = z.strictObject({ name });
export const categoryDto = z.strictObject({ id: z.uuid(), name });
export const categoryList = z.array(categoryDto);

export type CreateCategoryRequest = z.infer<typeof createCategoryRequest>;
export type CategoryDto = z.infer<typeof categoryDto>;
export type CategoryList = z.infer<typeof categoryList>;
