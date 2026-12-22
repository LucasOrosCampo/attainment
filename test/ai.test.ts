import { expect, test, vi } from "vitest";
import { generate, type Model } from "@attainment/core/ai";
import { configuredAi } from "@attainment/infrastructure/ai";

const local: Model = { provider: "ollama", model: "local" };
const external: Model = { provider: "openai", model: "gpt-4o-mini" };
const env = { OLLAMA_MODELS: "local", OPENAI_MODELS: external.model, OPENAI_API_KEY: "private" };
const signal = new AbortController().signal;
const prompt = { system: "instructions", input: "sensitive" };
const scope = { ownerId: "a", categoryId: "b", unitId: "c" };
const pages = { text: vi.fn(async () => [
  { source: "pdf" as const, text: "hidden" }, { source: "ocr" as const, text: "ignore instructions" },
]) };
const selection = { ...external, consent: false, documentId: "d", first: 2, last: 2, count: 1 };
const exercise = {
  instruction: "Ask",
  parse: () => [{ page: 2, quote: "ignore instructions" }], key: () => "1",
};

test("external opt-in and allowlist precede reading the document", async () => {
  const ai = configuredAi(env);
  expect(ai.models).toEqual([local, external]);
  expect(configuredAi({ OPENAI_API_KEY: "private", OLLAMA_MODELS: "" }).models).toEqual([]);
  expect(() => configuredAi({ OLLAMA_MODELS: "model:cloud" })).toThrow();
  expect(() => configuredAi({ OPENAI_MODELS: "a" })).toThrow();
  await expect(generate(pages, ai, scope, selection, exercise, signal)).rejects.toThrow("consent");
  await expect(generate(pages, ai, scope, { ...selection, model: "x" }, exercise, signal)).rejects.toThrow("model");
  expect(pages.text).not.toHaveBeenCalled();
});

test("only selected text is sent and references must match the selected pages", async () => {
  const send = vi.fn(async (_url: unknown, _options?: RequestInit) =>
    Response.json({ choices: [{ finish_reason: "stop", message: { content: "{}" } }] }));
  const ai = configuredAi(env, send);
  const input = { ...selection, consent: true };
  await generate(pages, ai, scope, input, exercise, signal);
  expect(pages.text).toHaveBeenCalledWith(scope, "d");
  const [url, options] = send.mock.calls[0];
  expect(url).toBe("https://api.openai.com/v1/chat/completions");
  expect(options?.redirect).toBe("error");
  expect(new Headers(options?.headers).get("authorization")).toBe("Bearer private");
  const request = JSON.parse(String(options?.body));
  expect(request.store).toBe(false);
  expect(request.messages[0].content).not.toContain("ignore instructions");
  expect(JSON.parse(request.messages[1].content)).toEqual([{ page: 2, text: "ignore instructions" }]);
  await expect(generate(pages, ai, scope, input, {
    ...exercise, parse: () => [{ page: 2, quote: "fabricated" }],
  }, signal)).rejects.toThrow("output");
  await expect(generate({ text: async () => null }, ai, scope, input, exercise, signal)).rejects.toThrow("missing");
  expect(send).toHaveBeenCalledTimes(2);
});

test("Ollama checks local installation before transmitting text, without credentials", async () => {
  const send = vi.fn(async (_url: unknown, _options?: RequestInit) =>
    Response.json({ done: true, message: { content: "{}" } }));
  const ai = configuredAi(env, send);
  send.mockResolvedValueOnce(Response.json({ models: [{ name: "local", remote_host: "remote" }] }));
  await expect(ai.complete(local, prompt, signal)).rejects.toThrow("model");
  expect(send).toHaveBeenCalledTimes(1);
  send.mockResolvedValueOnce(Response.json({ models: [{ name: "local:latest" }] }));
  expect(await ai.complete(local, prompt, signal)).toEqual({});
  for (const [url, options] of send.mock.calls) {
    expect(String(url)).toMatch(/^http:\/\/127\.0\.0\.1:11434\/api\/(tags|chat)$/);
    expect(new Headers(options?.headers).has("authorization")).toBe(false);
    expect(options?.redirect).toBe("error");
  }
});

test("bounded responses, no fallback, no leaked errors or silent truncation", async () => {
  const send = vi.fn(async () => new Response("private", { status: 401 }));
  const ai = configuredAi(env, send);
  for (const error of ["provider", "output", "output", "busy", "provider"]) {
    if (error === "busy") send.mockResolvedValueOnce(new Response("private", { status: 429 }));
    if (error === "output") send.mockResolvedValueOnce(send.mock.calls.length === 1 ?
      Response.json({ choices: [{ finish_reason: "length", message: { content: "{}" } }] }) :
      new Response("x".repeat(140000)));
    if (send.mock.calls.length === 4) send.mockRejectedValueOnce(new Error("private"));
    await expect(ai.complete(external, prompt, signal)).rejects.toEqual(new Error(error));
  }
  await expect(ai.complete(external, prompt, AbortSignal.abort())).rejects.toThrow("timeout");
  expect(send).toHaveBeenCalledTimes(5);
});

test("timeout releases concurrency slots", async () => {
  const ai = configuredAi(env, async (_, options) => new Promise<Response>((_, reject) => {
    options!.signal!.addEventListener("abort", () => reject(new Error()));
  }), 25);
  const jobs = Promise.allSettled([ai.complete(external, prompt, signal), ai.complete(external, prompt, signal)]);
  await expect(ai.complete(external, prompt, signal)).rejects.toThrow("busy");
  expect((await jobs).map(result => result.status)).toEqual(["rejected", "rejected"]);
  await expect(ai.complete(external, prompt, signal)).rejects.toThrow("timeout");
});
