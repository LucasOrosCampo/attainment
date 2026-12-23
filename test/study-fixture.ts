import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { vi } from "vitest";
import { composeApi } from "@attainment/hosts";
import { openDatabase } from "@attainment/infrastructure/sqlite";
import { resolveUser } from "@attainment/core/identity";

export const quote = "El corazón bombea sangre.";

export async function setupStudy(items: unknown[]) {
  const directory = await mkdtemp(join(tmpdir(), "attainment-study-"));
  let db = await openDatabase(directory);
  const identity = { provider: "test", subject: "student" };
  const ownerId = await resolveUser(db.users)(identity);
  const category = await db.categories.insert(ownerId, { name: "Salud", icon: "heart", color: "rose" });
  const categoryId = category!.id;
  const created = await db.units.insert({ categoryId, ownerId }, { title: "Anatomía", description: "" });
  if (!created || typeof created === "string") throw new Error("Could not create fixture unit");
  const scope = { ownerId, categoryId, unitId: created.unit.id };
  async function addDocument() {
    const info = { id: crypto.randomUUID(), name: "Apuntes", bytes: 42, pageCount: 1, lastPage: 1, ocrPages: 1, readingRevision: 0 };
    await db.documents.reserve(scope, { ...info, importKey: null, fingerprint: null, expiresAt: Date.now() + 1000 });
    await db.documents.finish(scope, info, [{ source: "ocr", text: quote }]);
    return info.id;
  }
  const documentId = await addDocument();
  const model = { provider: "ollama" as const, model: "test" };
  const complete = vi.fn(async (): Promise<unknown> => ({ items }));
  const connectApi = () => composeApi(db, request => request.headers.has("other") ? { ...identity, subject: "other" } : identity,
    { models: [model], complete });
  let api = connectApi();
  const base = "/api/categories/" + categoryId + "/units/" + scope.unitId;
  return {
    selection: { ...model, first: 1, last: 1, count: items.length, documentId, consent: false },
    get db() { return db; },
    scope, complete, addDocument,
    async restart() {
      db.close();
      db = await openDatabase(directory);
      api = connectApi();
    },
    call(path: string, data?: unknown, other = false, method = data ? "POST" : "GET") {
      const headers = new Headers({ "content-type": "application/json" });
      if (other) headers.set("other", "yes");
      return api.request((path.startsWith("/api/") ? "" : base) + path, { method, headers, body: JSON.stringify(data) });
    },
    async close() { db.close(); await rm(directory, { recursive: true, force: true }); },
  };
}
