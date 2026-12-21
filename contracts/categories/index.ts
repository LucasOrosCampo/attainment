import { z } from "zod";
import { categoryColors, categoryIcons } from "@attainment/core/categories";

export { categoryColors, categoryIcons };

export const updateCategoryRequest = z.strictObject({
  name: z.string().trim().min(1).max(100),
  color: z.enum(categoryColors),
  icon: z.enum(categoryIcons),
});
export const createCategoryRequest = updateCategoryRequest.extend({
  color: updateCategoryRequest.shape.color.default("teal"),
  icon: updateCategoryRequest.shape.icon.default("book"),
});
export const categoryDto = updateCategoryRequest.extend({ id: z.uuid() });
export const categoryList = z.array(categoryDto);

export type CreateCategoryRequest = z.input<typeof createCategoryRequest>;
export type UpdateCategoryRequest = z.infer<typeof updateCategoryRequest>;
export type CategoryDto = z.infer<typeof categoryDto>;
export type CategoryList = z.infer<typeof categoryList>;
