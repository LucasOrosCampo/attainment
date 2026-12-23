import { expect, test, vi } from "vitest";
import {
  finishExamSubmission, forgetExamSubmission, pendingExamSubmissions, rememberExamSubmission,
} from "../web/src/lib/exam-submission.ts";
import { browserStorage } from "./storage-fixture.ts";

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

test("a hung submission times out and looks up the same ID", async ({ onTestFinished }) => {
  vi.useFakeTimers();
  const send = vi.fn<typeof fetch>()
    .mockImplementationOnce((_url, options) => new Promise((_resolve, reject) => {
      options!.signal!.addEventListener("abort", () => reject(new Error("Timed out")));
    }))
    .mockResolvedValueOnce(Response.json(result));
  vi.stubGlobal("fetch", send);
  onTestFinished(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
  const finished = finishExamSubmission(path, snapshot, false);
  await vi.advanceTimersByTimeAsync(9_999);
  expect(send).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1);
  await expect(finished).resolves.toEqual(result);
  expect(send.mock.calls[0][1]?.signal?.aborted).toBe(true);
  expect(send.mock.calls[1][0]).toBe(path + "/" + snapshot.id);
});

test("attempts persist across reloads and confirming one leaves the other intact", async ({ onTestFinished }) => {
  vi.stubGlobal("localStorage", browserStorage());
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const another = { id: crypto.randomUUID(), answers: [2] };
  expect(rememberExamSubmission(path, snapshot)).toBe(true);
  expect(rememberExamSubmission(path, another)).toBe(true);
  vi.resetModules();
  const reloaded = await import("../web/src/lib/exam-submission.ts");
  expect(reloaded.pendingExamSubmissions(path, 1)).toEqual([snapshot, another]);
  expect(reloaded.pendingExamSubmissions("/api/exams/other/attempts", 1)).toEqual([]);
  reloaded.forgetExamSubmission(path, snapshot.id);
  expect(reloaded.pendingExamSubmissions(path, 1)).toEqual([another]);
  reloaded.forgetExamSubmission(path, another.id);
  forgetExamSubmission(path, snapshot.id);
  forgetExamSubmission(path, another.id);
  expect(pendingExamSubmissions(path, 1)).toEqual([]);
});
