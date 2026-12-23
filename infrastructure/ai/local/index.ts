import type { AiProvider } from "@attainment/core/ai";
import { configuredAi } from "../index.ts";

export interface KeyStore {
  read(): Promise<string | null>;
  write(key: string): Promise<void>;
  remove(): Promise<void>;
}

export async function localAi(env: NodeJS.ProcessEnv, store?: KeyStore, send = fetch) {
  const environmentKey = env.OPENAI_API_KEY?.trim() || null;
  const model = env.OPENAI_MODELS?.trim() || "gpt-4o-mini";
  let storageError = false;
  let key = environmentKey ?? await store?.read().catch(() => {
    storageError = true;
    return null;
  }) ?? null;
  function configure(secret: string | null) {
    return configuredAi({
      OLLAMA_MODELS: env.OLLAMA_MODELS ?? "",
      OPENAI_MODELS: secret ? model : "",
      OPENAI_API_KEY: secret ?? undefined,
    }, send);
  }
  let provider = configure(key);
  const ai: AiProvider = {
    get models() { return provider.models; },
    complete: (model, prompt, signal) => provider.complete(model, prompt, signal),
  };
  let saving = false;

  async function change(next: string | null) {
    if (environmentKey) return "managed" as const;
    if (saving) return "busy" as const;
    saving = true;
    try {
      const updated = configure(next);
      if (next) await store?.write(next);
      else await store?.remove();
      key = next;
      provider = updated;
      storageError = false;
      return null;
    } catch {
      return "storage" as const;
    } finally {
      saving = false;
    }
  }

  return {
    ai,
    status: () => ({ configured: key !== null, persistent: !!store, managed: !!environmentKey, storageError }),
    change,
  };
}

export type LocalAi = Awaited<ReturnType<typeof localAi>>;
