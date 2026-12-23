import { GenerationError, type AiProvider, type Model } from "@attainment/core/ai";

const ollama = "http://127.0.0.1:11434/api/";
const openai = "https://api.openai.com/v1/chat/completions";

async function boundedJson(response: Response, maxBytes: number, allowErrorResponse = false) {
  if ((!response.ok && !allowErrorResponse) || !response.body) {
    await response.body?.cancel();
    throw new GenerationError(response.status === 429 ? "busy" : "provider");
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let text = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return JSON.parse(text + decoder.decode());
      maxBytes -= value.byteLength;
      if (maxBytes < 0) throw new GenerationError("output");
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel();
  }
}

async function openAiError(response: Response) {
  if (response.status === 429) {
    const body = await boundedJson(response, 16 * 1024, true).catch(() => null);
    throw new GenerationError(body?.error?.code === "insufficient_quota" ? "providerQuota" : "busy");
  }
  await response.body?.cancel();
  if (response.status === 401) throw new GenerationError("providerKey");
  if (response.status === 403 || response.status === 404) throw new GenerationError("providerAccess");
  throw new GenerationError("provider");
}
function configuredModels(env: Record<string, string | undefined>) {
  const models: Model[] = [];
  function add(provider: Model["provider"], csv: string) {
    for (const model of new Set(csv.split(",").map(s => s.trim()).filter(Boolean))) {
      if (!/^[\w][\w.:-]{0,99}$/.test(model) || (provider === "ollama" && /cloud/i.test(model))) {
        throw new Error("Invalid AI model configuration");
      }
      models.push({ provider, model });
    }
  }
  add("ollama", env.OLLAMA_MODELS ?? "qwen2.5:7b");
  if (env.OPENAI_MODELS?.trim()) {
    if (!env.OPENAI_API_KEY?.trim()) throw new Error("OPENAI_API_KEY required for OPENAI_MODELS");
    add("openai", env.OPENAI_MODELS);
  }
  return models;
}

// Fixed origins, no redirects and no fallback across providers. Never propagate upstream errors.
export function configuredAi(env: Record<string, string | undefined>, send = fetch, timeout = 120_000): AiProvider {
  const key = env.OPENAI_API_KEY?.trim();
  const models = configuredModels(env);
  return {
    models,
    async complete({ provider, model }, prompt, cancellation) {
      if (cancellation.aborted) throw new GenerationError("cancelled");
      if (!models.some(m => m.provider === provider && m.model === model)) throw new GenerationError("model");
      const deadline = AbortSignal.timeout(timeout);
      const signal = AbortSignal.any([cancellation, deadline]);
      try {
        signal.throwIfAborted();
        const local = provider === "ollama";
        if (local) {
          const tags = await boundedJson(await send(ollama + "tags", { signal, redirect: "error" }), 1024 * 1024);
          signal.throwIfAborted();
          const installed = tags?.models?.some((m: { name: string; remote_host?: string; remote_model?: string }) =>
            (m.name === model || m.name === model + ":latest") && !m.remote_host && !m.remote_model);
          if (!installed) throw new GenerationError("model");
        }
        const headers = new Headers({ "content-type": "application/json" });
        if (!local) headers.set("authorization", "Bearer " + key);
        const body = JSON.stringify({
          model, stream: false,
          messages: [{ role: "system", content: prompt.system }, { role: "user", content: prompt.input }],
          ...(local
            ? { format: "json", options: { num_ctx: 16384, num_predict: 4096 } }
            : { response_format: { type: "json_object" }, max_completion_tokens: 4096, store: false }),
        });
        const response = await send(local ? ollama + "chat" : openai, {
          method: "POST", headers, body, signal, redirect: "error",
        });
        if (!local && !response.ok) await openAiError(response);
        const data = await boundedJson(response, 128 * 1024);
        signal.throwIfAborted();
        const choice = data?.choices?.[0];
        const content = local ? data?.message?.content : choice?.message?.content;
        if (typeof content !== "string" || (local ? !data.done || data.done_reason === "length"
          : choice.finish_reason !== "stop" || choice.message.refusal)) throw new GenerationError("output");
        try { return JSON.parse(content) as unknown; }
        catch { throw new GenerationError("output"); }
      } catch (error) {
        if (signal.aborted) {
          throw new GenerationError(deadline.aborted && signal.reason === deadline.reason ? "timeout" : "cancelled");
        }
        if (error instanceof GenerationError) throw error;
        throw new GenerationError("provider");
      }
    },
  };
}
