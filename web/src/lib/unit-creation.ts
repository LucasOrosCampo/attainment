import { z } from "zod";
import { unitCreationKey, unitRequest } from "@attainment/contracts/units";
import { progressKeys, readProgress, writeProgress } from "./local-progress.ts";

const schema = z.object({ key: unitCreationKey, details: unitRequest });
type UnitCreation = z.infer<typeof schema>;
const inMemory = new Map<string, UnitCreation>();
const prefix = (categoryId: string) => "attainment:unit-creation:" + categoryId + "/";
const storageKey = (categoryId: string, key: string) => prefix(categoryId) + key;

export function pendingUnitCreation(categoryId: string) {
  const start = prefix(categoryId);
  const keys = new Set([...progressKeys(start), ...inMemory.keys()].filter(key => key.startsWith(start)));
  for (const key of keys) {
    const saved = schema.safeParse(inMemory.get(key) ?? readProgress(key));
    if (saved.success && storageKey(categoryId, saved.data.key) === key) return saved.data;
  }
}

export function rememberUnitCreation(categoryId: string, details: UnitCreation["details"]) {
  const pending = { key: crypto.randomUUID(), details: unitRequest.parse(details) };
  const key = storageKey(categoryId, pending.key);
  if (!writeProgress(key, pending)) inMemory.set(key, pending);
  return pending;
}

export function forgetUnitCreation(categoryId: string, id: string) {
  const key = storageKey(categoryId, id);
  inMemory.delete(categoryId);
  writeProgress(key, undefined);
}
