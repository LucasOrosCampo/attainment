import { z } from "zod";
import { maxDescriptionLength, maxTitleLength } from "@attainment/core/units";
import { categoryDto } from "../categories/index.ts";

export { maxDescriptionLength, maxTitleLength };

export const unitRequest = z.strictObject({
  title: z.string().trim().min(1).max(maxTitleLength),
  description: z.string().trim().max(maxDescriptionLength).default(""),
});
const orderIds = z.array(z.uuid()).min(1);
export const orderRequest = z.strictObject({ expectedIds: orderIds, ids: orderIds });
export const unitCreationKey = z.uuid();
export const unitUpdateRequest = unitRequest.extend({ revision: z.int().nonnegative() });
export const unitDto = unitUpdateRequest.extend({ id: z.uuid() });
export const unitList = unitDto.array();
export const unitCollection = z.strictObject({ category: categoryDto, units: unitList });

export type OrderRequest = z.infer<typeof orderRequest>;
export type UnitDto = z.infer<typeof unitDto>;
export type UnitRequest = z.infer<typeof unitRequest>;
export type UnitCollection = z.infer<typeof unitCollection>;
