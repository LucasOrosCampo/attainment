import { expect, test } from "vitest";
import { quote, setupStudy } from "./study-fixture.ts";
import { ankiText } from "../web/src/lib/anki.ts";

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
  const { call, selection, close, db, scope, addDocument } = await setupStudy([item]);
  onTestFinished(close);
  const card = { ...item, id: crypto.randomUUID() };
  const batch = { documentId: selection.documentId, cards: [card] };
  expect((await call("/cards", { ...batch, cards: [{ ...card, quote: "inventado" }] })).status).toBe(422);
  expect((await call("/cards", batch, true)).status).toBe(404);
  const responses = await Promise.all([call("/cards", batch), call("/cards", batch)]);
  expect(responses.map(response => response.status)).toEqual([201, 201]);
  const [created, repeated] = await Promise.all(responses.map(response => response.json()));
  expect(repeated).toEqual(created);
  const otherDocument = await addDocument();
  expect((await call("/cards", { ...batch, documentId: otherDocument })).status).toBe(409);
  expect((await call("/cards", { ...batch, cards: [card, { ...card, id: crypto.randomUUID() }] })).status).toBe(409);
  expect((await call("/documents/" + selection.documentId, undefined, false, "DELETE")).status).toBe(204);
  const replay = await call("/cards", batch);
  expect(replay.status).toBe(201);
  expect(await replay.json()).toEqual(created);
  expect((await call("/cards", batch, true)).status).toBe(404);
  expect((await call("/cards", { ...batch, cards: [{ ...card, id: crypto.randomUUID() }] })).status).toBe(404);
  expect((await call("/cards", { ...batch, cards: [{ ...card, back: "Distinta" }] })).status).toBe(409);
  expect(await db.cards.findByIds(scope, [card.id])).toMatchObject([{ documentId: selection.documentId }]);
  expect(await (await call("/cards")).json()).toMatchObject([{ ...card, document: "Apuntes" }]);
  expect((await call("", undefined, false, "DELETE")).status).toBe(409);
  expect((await call("/cards/" + card.id, undefined, true, "DELETE")).status).toBe(404);
  expect((await call("/cards/" + card.id, undefined, false, "DELETE")).status).toBe(204);
});

test("Anki text marks stable note GUIDs and preserves both rows when fronts coincide", () => {
  const card = { ...item, document: "Fuente", id: crypto.randomUUID(), front: '#Una "pregunta"\ncon\ttabulador' };
  const other = { ...card, id: crypto.randomUUID(), back: "Otra respuesta" };
  const file = ankiText([card, other], "Unidad");
  expect(file.split("\n").slice(4)).toEqual([
    "#guid column:1",
    "#columns:GUID\tFront\tBack",
    '"' + card.id + '"\t"#Una ""pregunta"" con tabulador"\t"Sangre (Fuente, pág. 1)"',
    '"' + other.id + '"\t"#Una ""pregunta"" con tabulador"\t"Otra respuesta (Fuente, pág. 1)"',
  ]);
});
