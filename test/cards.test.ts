import { changeCard } from "../core/cards/review.ts";
import { expect, test, vi } from "vitest";
import { quote, setupStudy } from "./study-fixture.ts";
import { ankiText } from "../web/src/lib/anki.ts";
import { cardDto, reviewEstimate } from "@attainment/contracts/cards";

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

test("retries after partial or total deletion cannot restore cards, even after restart", async ({ onTestFinished }) => {
  const fixture = await setupStudy([item]);
  const { call, scope, selection, restart, close } = fixture;
  onTestFinished(close);
  const first = { ...item, id: crypto.randomUUID() };
  const second = { ...item, id: crypto.randomUUID(), front: "¿Qué circula?" };
  const batch = { documentId: selection.documentId, cards: [first, second] };
  const remove = (id: string) => call("/cards/" + id, undefined, false, "DELETE");

  expect((await call("/cards", batch)).status).toBe(201);
  expect((await remove(first.id)).status).toBe(204);
  const partial = await call("/cards", batch);
  expect(partial.status).toBe(409);
  expect(await partial.json()).toEqual({ error: "deleted" });
  expect(await (await call("/cards")).json()).toMatchObject([{ id: second.id }]);
  expect((await remove(second.id)).status).toBe(204);

  await restart();
  const deleted = await call("/cards", batch);
  expect(deleted.status).toBe(409);
  expect(await deleted.json()).toEqual({ error: "deleted" });
  expect((await call("/cards", batch, true)).status).toBe(404);
  expect((await call("/documents/" + selection.documentId + "/text")).status).toBe(200);
  // The write also guards against a deletion between checking the request and inserting.
  await fixture.db.cards.insert(scope, batch.documentId, batch.cards);
  expect(await (await call("/cards")).json()).toEqual([]);

  const fresh = { ...batch, cards: [{ ...first, id: crypto.randomUUID() }] };
  expect((await call("/cards", fresh)).status).toBe(201);
  expect(await (await call("/cards")).json()).toMatchObject([{ id: fresh.cards[0].id }]);
  expect((await remove(fresh.cards[0].id)).status).toBe(204);
  expect((await call("/documents/" + selection.documentId, undefined, false, "DELETE")).status).toBe(204);
  expect((await call("", undefined, false, "DELETE")).status).toBe(204);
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

test("the active review estimate is scoped, recalculated at request time and absent from the deck", async ({ onTestFinished }) => {
  const { call, close } = await setupStudy([]);
  onTestFinished(close);
  const id = crypto.randomUUID();
  const path = "/cards/" + id;
  expect((await call("/cards/manual", { id, front: "Pregunta", back: "Respuesta" })).status).toBe(201);
  const clock = vi.spyOn(Date, "now");
  try {
    clock.mockReturnValue(2000000000000);
    const first = await (await call(path, { action: "grade", version: 0, grade: 4 })).json();
    expect(first).not.toContainEqual(expect.objectContaining({ intervals: expect.anything() }));
    const [{ due }] = cardDto.array().parse(first);
    expect((await call(path + "/estimate", undefined, true)).status).toBe(404);
    expect(reviewEstimate.parse(await (await call(path + "/estimate")).json()).intervals).toBeNull();
    clock.mockReturnValue(due);
    const early = reviewEstimate.parse(await (await call(path + "/estimate")).json());
    const lateTime = due + 30 * 24 * 60 * 60 * 1000;
    clock.mockReturnValue(lateTime);
    const late = reviewEstimate.parse(await (await call(path + "/estimate")).json());
    expect(late.card.version).toBe(1);
    expect(late.intervals?.[2]).not.toBe(early.intervals?.[2]);
    const marked = await (await call(path, { action: "grade", version: late.card.version, grade: 3 })).json();
    expect(cardDto.array().parse(marked)[0].due - lateTime).toBe(late.intervals?.[2]);
    const rows = await (await call("/cards")).json();
    expect(rows).not.toContainEqual(expect.objectContaining({ intervals: expect.anything() }));
  } finally {
    clock.mockRestore();
  }
});
