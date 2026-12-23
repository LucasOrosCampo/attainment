import { expect, test } from "vitest";
import { quote, setupStudy } from "./study-fixture.ts";

const item = {
  question: "¿Qué bombea el corazón?", options: ["Agua", "Sangre", "Aire", "Oxígeno"],
  correct: 1, explanation: "Bombea sangre por los vasos.", page: 1, quote,
};

test("QCM validates options, solution and evidence and never exposes the answer key in the exam", async ({ onTestFinished }) => {
  const { call, selection, complete, close } = await setupStudy([item]);
  onTestFinished(close);
  const input = { id: crypto.randomUUID(), selection };
  expect((await call("/exams", input, true)).status).toBe(404);
  expect(complete).not.toHaveBeenCalled();
  for (const bad of [{ correct: 4 }, { options: ["A", "B", "a", "C"] }, { quote: "inventado" }, { extra: "x" }]) {
    complete.mockResolvedValueOnce({ items: [{ ...item, ...bad }] });
    expect((await call("/exams", input)).status).toBe(422);
  }
  expect(await (await call("/exams")).json()).toEqual([]);
  const exam = await (await call("/exams", input)).json();
  expect(exam).toEqual({ id: input.id, document: "Apuntes", created: expect.any(Number), attempts: [],
    items: [{ question: item.question, options: item.options }] });
  expect(await (await call("/exams", input)).json()).toEqual(exam);
  expect(complete).toHaveBeenCalledTimes(5);
  expect(await (await call("/exams")).json()).toEqual([exam]);
  expect(await (await call("/api/exams")).json()).toMatchObject([{ total: 1 }]);
  expect(await (await call("/api/exams", undefined, true)).json()).toEqual([]);
});

test("only complete answers are graded, retries are safe and feedback and history stay private", async ({ onTestFinished }) => {
  const { call, selection, close } = await setupStudy([item, { ...item, question: "¿Qué circula?", correct: 0 }]);
  onTestFinished(close);
  const id = crypto.randomUUID();
  expect((await call("/exams", { id, selection })).status).toBe(201);
  const path = "/exams/" + id;
  const attempts = path + "/attempts";
  const submission = { id: crypto.randomUUID(), answers: [1, 2] };
  expect((await call(attempts, { ...submission, score: 2 })).status).toBe(400);
  expect((await call(attempts, { ...submission, answers: [1] })).status).toBe(400);
  expect((await call(attempts, submission, true)).status).toBe(404);
  const result = await (await call(attempts, submission)).json();
  expect(result).toMatchObject({ score: 1, ...submission, items: [item, expect.any(Object)] });
  expect(await (await call(attempts, submission)).json()).toEqual(result);
  expect((await call(attempts, { ...submission, answers: [1, 0] })).status).toBe(409);
  expect(await (await call(attempts, { id: crypto.randomUUID(), answers: [1, 0] })).json()).toMatchObject({ score: 2 });
  const list = await (await call("/exams")).text();
  expect(JSON.parse(list)[0].attempts).toHaveLength(2);
  expect(list).not.toMatch(/correct|quote|explanation|answers/);
  const review = attempts + "/" + submission.id;
  expect((await call(review, undefined, true)).status).toBe(404);
  expect(await (await call(review)).json()).toEqual(result);
  expect((await call(path, undefined, true, "DELETE")).status).toBe(404);
  expect((await call(path, undefined, false, "DELETE")).status).toBe(204);
  expect((await call(review)).status).toBe(404);
});

test("parallel retries never start a second generation in the same process", async ({ onTestFinished }) => {
  const { call, selection, complete, close } = await setupStudy([item]);
  onTestFinished(close);
  const input = { id: crypto.randomUUID(), selection };
  let start!: () => void;
  let finish!: (value: unknown) => void;
  const started = new Promise<void>(resolve => { start = resolve; });
  const response = new Promise<unknown>(resolve => { finish = resolve; });
  complete.mockImplementationOnce(() => {
    start();
    return response;
  });
  const first = call("/exams", input);
  await started;
  const retry = await call("/exams", input);
  finish({ items: [item] });
  expect((await first).status).toBe(201);
  expect(retry.status).toBe(429);
  expect((await call("/exams", input)).status).toBe(201);
  expect(complete).toHaveBeenCalledTimes(1);
});

test("replaying a deleted exam stays rejected after restart without contacting AI", async ({ onTestFinished }) => {
  const fixture = await setupStudy([item]);
  const { call, selection, restart, close, complete, scope } = fixture;
  onTestFinished(close);
  const input = { id: crypto.randomUUID(), selection };
  expect((await call("/exams", input)).status).toBe(201);
  expect((await call("/exams/" + input.id, undefined, false, "DELETE")).status).toBe(204);
  await restart();
  const replay = await call("/exams", input);
  expect(replay.status).toBe(409);
  expect(await replay.json()).toEqual({ error: "examDeleted" });
  expect((await call("/exams", input, true)).status).toBe(404);
  expect(complete).toHaveBeenCalledTimes(1);
  // A generation already in flight in another process must not restore the exam either.
  await fixture.db.exams.insert(scope, input.id, selection, [item]);
  expect(await (await call("/exams")).json()).toEqual([]);
  expect((await call("/exams", { ...input, id: crypto.randomUUID() })).status).toBe(201);
});
