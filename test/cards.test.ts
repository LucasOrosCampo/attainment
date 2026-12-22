import { expect, test } from "vitest";
import { quote, setupStudy } from "./study-fixture.ts";
import { ankiText } from "../web/src/lib/anki.ts";
import { changeCard } from "../core/cards/review.ts";

const item = { front: "¿Qué bombea el corazón?", back: "Sangre", page: 1, quote };

test("preview is private, grounded, strict and side-effect free", async ({ onTestFinished }) => {
  const { call, selection, close, complete } = await setupStudy([item]);
  onTestFinished(close);
  expect((await call("/cards/preview", selection, true)).status).toBe(404);
  expect((await call("/cards/preview", { ...selection, prompt: "x" })).status).toBe(400);
  expect(complete).not.toHaveBeenCalled();
  expect(await (await call("/cards/preview", selection)).json()).toEqual([item]);
  complete.mockResolvedValueOnce({ items: [{ ...item, page: 2 }] });
  expect((await call("/cards/preview", selection)).status).toBe(422);
  expect(await (await call("/cards")).json()).toEqual([]);
});

test("save verifies citations and supports retries, isolation and PDF removal", async ({ onTestFinished }) => {
  const { call, selection, close } = await setupStudy([item]);
  onTestFinished(close);
  const card = { ...item, id: crypto.randomUUID() };
  const batch = { documentId: selection.documentId, cards: [card] };
  expect((await call("/cards", { ...batch, cards: [{ ...card, quote: "inventado" }] })).status).toBe(422);
  expect((await call("/cards", batch, true)).status).toBe(404);
  for (let n = 0; n < 2; n++) expect((await call("/cards", batch)).status).toBe(201);
  expect((await call("/cards", { ...batch, cards: [card, { ...card, id: crypto.randomUUID() }] })).status).toBe(409);
  expect((await call("/documents/" + selection.documentId, undefined, false, "DELETE")).status).toBe(204);
  expect(await (await call("/cards")).json()).toMatchObject([{ ...card, document: "Apuntes" }]);
  expect((await call("", undefined, false, "DELETE")).status).toBe(409);
  expect((await call("/cards/" + card.id, undefined, true, "DELETE")).status).toBe(404);
  expect((await call("/cards/" + card.id, undefined, false, "DELETE")).status).toBe(204);
});


test("Anki text keeps two quoted fields even with newlines, quotes and tabs", () => {
  const file = ankiText([{ ...item, document: "Fuente", id: "x", front: '#Una "pregunta"\ncon\ttabulador' }], "Unidad");
  expect(file.split("\n")).toHaveLength(5);
  expect(file.split("\n").at(-1)).toBe('"#Una ""pregunta"" con tabulador"\t"Sangre (Fuente, pág. 1)"');
});

test("FSRS grades are atomic, due-based and reversible, even from two tabs", async ({ onTestFinished }) => {
  const { call, close } = await setupStudy([]);
  onTestFinished(close);
  const card = { front: "Pregunta", back: "Respuesta", id: crypto.randomUUID() };
  const path = "/cards/" + card.id;
  const grade = { action: "grade", version: 0, grade: 1 };
  expect((await call("/cards/manual", card)).status).toBe(201);
  expect(await (await call("/api/cards")).json()).toMatchObject([{ total: 1, due: 1 }]);
  expect(await (await call("/api/cards", undefined, true)).json()).toEqual([]);
  expect((await call(path, grade, true)).status).toBe(404);
  expect((await call(path, { ...grade, grade: 5 })).status).toBe(400);
  const both = await Promise.all([call(path, grade), call(path, grade)]);
  expect(both.map(r => r.status).sort()).toEqual([200, 409]);
  expect(await (await call("/cards")).json()).toMatchObject([{ reviews: 1, version: 1, undo: true }]);
  expect((await call(path, { ...grade, version: 1 })).status).toBe(409);
  expect(await (await call(path, { action: "undo", version: 1 })).json()).toMatchObject([{ due: 0, reviews: 0 }]);
  expect((await call(path, { action: "suspend", version: 2 })).status).toBe(200);
  expect((await call(path, { ...grade, version: 3 })).status).toBe(409);
  expect((await call(path, { action: "resume", version: 3 })).status).toBe(200);
  expect((await call(path, { ...grade, grade: 4, version: 4 })).status).toBe(200);
  expect(await (await call("/api/cards")).json()).toMatchObject([{ total: 1, due: 0 }]);
  expect(await (await call(path, { action: "edit", version: 5, front: "P", back: "R" })).json())
    .toMatchObject([{ front: "P", reviews: 1 }]);
  expect(await (await call(path, { action: "reset", version: 6 })).json()).toMatchObject([{ due: 0, reviews: 0 }]);
});


test("a learning step matures, survives serialization, and undo restores its exact previous due date", () => {
  const card = { ...item, id: "c", document: "test", suspended: false, version: 0, progress: null };
  const reviewed = changeCard(card, { action: "grade", version: 0, grade: 3 }, 100000)!;
  const later = reviewed.progress!.current.due;
  expect(later).toBeGreaterThan(100000);
  const next = changeCard(JSON.parse(JSON.stringify(reviewed)), { action: "grade", version: 1, grade: 3 }, later)!;
  expect(next.progress!.current.reps).toBe(2);
  expect(next.progress!.current.due).toBeGreaterThan(later);
  const undone = changeCard(next, { action: "undo", version: 2 }, later)!;
  expect(undone.progress!.current).toEqual(reviewed.progress!.current);
});
