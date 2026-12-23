import { localAiStatus, modelDto, type LocalAiStatus, type Model } from "@attainment/contracts/ai";

export interface AiClient {
  list(signal: AbortSignal): Promise<Model[]>;
  settings(signal: AbortSignal): Promise<LocalAiStatus | null>;
  changeKey(key: string | null): Promise<LocalAiStatus>;
}

const settingsPath = "/api/local/openai";

export const httpAi: AiClient = {
  async list(signal) {
    const response = await fetch("/api/ai", { signal });
    if (!response.ok) throw new Error("No se pudo cargar el catálogo de modelos.");
    return modelDto.array().parse(await response.json());
  },
  async settings(signal) {
    const response = await fetch(settingsPath, { signal });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error("No se pudo consultar la configuración de OpenAI.");
    return localAiStatus.parse(await response.json());
  },
  async changeKey(key) {
    const response = await fetch(settingsPath, key === null ? { method: "DELETE" } : {
      method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key }),
    });
    if (response.status === 400) throw new Error("Pega una clave de la API de OpenAI que empiece por sk-.");
    if (!response.ok) throw new Error("No se pudo cambiar la clave. Comprueba que Attainment sigue abierto y vuelve a intentarlo.");
    return localAiStatus.parse(await response.json());
  },
};
