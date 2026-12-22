import { expect, test } from "vitest";
import { quote, setupStudy } from "./study-fixture.ts";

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

import { ankiText } from "../web/src/lib/anki.ts";

test("Anki text keeps two quoted fields even with newlines, quotes and tabs", () => {
  const file = ankiText([{ ...item, document: "Fuente", id: "x", front: '#Una "pregunta"\ncon\ttabulador' }], "Unidad");
  expect(file.split("\n")).toHaveLength(5);
  expect(file.split("\n").at(-1)).toBe('"#Una ""pregunta"" con tabulador"\t"Sangre (Fuente, pág. 1)"');
});
