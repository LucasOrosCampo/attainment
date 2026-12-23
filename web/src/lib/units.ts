import {
  unitCollection, unitDto, unitList, type OrderRequest, type UnitCollection, type UnitDto, type UnitRequest,
} from "@attainment/contracts/units";

export interface UnitClient {
  list(categoryId: string, signal: AbortSignal): Promise<UnitCollection>;
  create(categoryId: string, details: UnitRequest, key: string): Promise<UnitDto>;
  update(categoryId: string, id: string, details: UnitRequest, revision: number): Promise<UnitDto>;
  remove(categoryId: string, id: string): Promise<void>;
  reorder(categoryId: string, order: OrderRequest): Promise<UnitDto[]>;
}

export class MissingUnit extends Error {}
export class NonEmptyUnit extends Error {}
export class OrderConflict extends Error {}
export class UnitCreationConflict extends Error {}
export class DeletedUnitCreation extends Error {}
export class UnitEditConflict extends Error {
  readonly current: UnitDto;
  constructor(current: UnitDto) {
    super("La unidad se modificó en otra sesión.");
    this.current = current;
  }
}

async function request(categoryId: string, suffix: string, init: RequestInit) {
  const response = await fetch("/api/categories/" + encodeURIComponent(categoryId) + "/units" + suffix, init);
  if (response.status === 404) throw new MissingUnit();
  if (response.status === 410 && init.method === "POST") throw new DeletedUnitCreation();
  if (response.status === 409 && init.method === "DELETE") throw new NonEmptyUnit();
  if (response.status === 409 && init.method === "POST") throw new UnitCreationConflict();
  if (response.status === 409 && init.method === "PUT" && suffix !== "/order") {
    throw new UnitEditConflict(unitDto.parse((await response.json()).current));
  }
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
  async create(categoryId, details, key) {
    const init = json("POST", details);
    const response = await request(categoryId, "", { ...init, headers: { ...init.headers, "Idempotency-Key": key } });
    return unitDto.parse(await response.json());
  },
  async update(categoryId, id, details, revision) {
    const response = await request(categoryId, "/" + id, json("PUT", { ...details, revision }));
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
