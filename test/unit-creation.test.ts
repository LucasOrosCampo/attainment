import { expect, test, vi } from "vitest";
import { pendingUnitCreation, rememberUnitCreation } from "../web/src/lib/unit-creation.ts";
import { browserStorage } from "./storage-fixture.ts";

test("pending unit creation survives reload and is cleared by its own confirmation", async ({ onTestFinished }) => {
  vi.stubGlobal("localStorage", browserStorage());
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const category = "anatomy";
  const pending = rememberUnitCreation(category, { title: "Heart", description: "Pulmonary circulation" });
  const other = rememberUnitCreation(category, { title: "Lungs", description: "" });
  vi.resetModules();
  const reloaded = await import("../web/src/lib/unit-creation.ts");
  expect(reloaded.pendingUnitCreation(category)).toEqual(pending);
  expect(reloaded.pendingUnitCreation("another-category")).toBeUndefined();
  reloaded.forgetUnitCreation(category, crypto.randomUUID());
  expect(reloaded.pendingUnitCreation(category)).toEqual(pending);
  reloaded.forgetUnitCreation(category, pending.key);
  expect(reloaded.pendingUnitCreation(category)).toEqual(other);
  reloaded.forgetUnitCreation(category, other.key);
  expect(pendingUnitCreation(category)).toBeUndefined();
});
