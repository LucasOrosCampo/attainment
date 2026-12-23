import { expect, test, vi } from "vitest";
import { finishExamSubmission } from "../web/src/lib/exam-submission.ts";

const path = "/api/exams/exam/attempts";
const snapshot = { id: "00000000-0000-4000-8000-000000000001", answers: [1] };
const result = {
  ...snapshot, score: 1, submitted: 1, items: [{
    question: "¿Qué bombea el corazón?", options: ["Agua", "Sangre", "Aire", "Oxígeno"],
    correct: 1, explanation: "Bombea sangre.", page: 1, quote: "El corazón bombea sangre.",
  }],
};

test("a lost response is recovered by attempt ID", async ({ onTestFinished }) => {
  const send = vi.fn<typeof fetch>().mockRejectedValueOnce(new Error("network"))
    .mockResolvedValueOnce(Response.json(result));
  vi.stubGlobal("fetch", send);
  onTestFinished(() => { vi.unstubAllGlobals(); });
  await expect(finishExamSubmission(path, snapshot, false)).resolves.toEqual(result);
  expect(send.mock.calls.map(([url, options]) => [url, options?.method])).toEqual([
    [path, "POST"], [path + "/" + snapshot.id, "GET"],
  ]);
});

test("recovery waits for a definitive 404 before resending the same submission", async ({ onTestFinished }) => {
  const send = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(new Response(null, { status: 404 })).mockResolvedValueOnce(Response.json(result));
  vi.stubGlobal("fetch", send);
  onTestFinished(() => { vi.unstubAllGlobals(); });
  await expect(finishExamSubmission(path, snapshot, true)).rejects.toMatchObject({ status: 503 });
  expect(send).toHaveBeenCalledTimes(1);
  await expect(finishExamSubmission(path, snapshot, true)).resolves.toEqual(result);
  expect(send.mock.calls.map(([url, options]) => [url, options?.method, options?.body])).toEqual([
    [path + "/" + snapshot.id, "GET", undefined],
    [path + "/" + snapshot.id, "GET", undefined],
    [path, "POST", JSON.stringify(snapshot)],
  ]);
});
