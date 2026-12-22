import {
  unitCollection, unitDto, unitList, type OrderRequest, type UnitCollection, type UnitDto, type UnitRequest,
} from "@attainment/contracts/units";

export interface UnitClient {
  list(categoryId: string, signal: AbortSignal): Promise<UnitCollection>;
  create(categoryId: string, details: UnitRequest): Promise<UnitDto>;
  update(categoryId: string, id: string, details: UnitRequest): Promise<UnitDto>;
  remove(categoryId: string, id: string): Promise<void>;
  reorder(categoryId: string, order: OrderRequest): Promise<UnitDto[]>;
}

export class MissingUnit extends Error {}
export class NonEmptyUnit extends Error {}
export class OrderConflict extends Error {}

async function request(categoryId: string, suffix: string, init: RequestInit) {
  const response = await fetch("/api/categories/" + encodeURIComponent(categoryId) + "/units" + suffix, init);
  if (response.status === 404) throw new MissingUnit();
  if (response.status === 409 && init.method === "DELETE") throw new NonEmptyUnit();
  if (response.status === 409) throw new OrderConflict();
  if (!response.ok) throw new Error("Unit request failed");
  return response;
}

function json(method: "POST" | "PUT", data: unknown) {
  return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) };
}

export const httpUnits: UnitClient = {
  async list(categoryId, signal) {
    const response = await request(categoryId, "", { signal });
    return unitCollection.parse(await response.json());
  },
  async create(categoryId, details) {
    const response = await request(categoryId, "", json("POST", details));
    return unitDto.parse(await response.json());
  },
  async update(categoryId, id, details) {
    const response = await request(categoryId, "/" + id, json("PUT", details));
    return unitDto.parse(await response.json());
  },
  async remove(categoryId, id) {
    await request(categoryId, "/" + id, { method: "DELETE" });
  },
  async reorder(categoryId, order) {
    const response = await request(categoryId, "/order", json("PUT", order));
    return unitList.parse(await response.json());
  },
};
