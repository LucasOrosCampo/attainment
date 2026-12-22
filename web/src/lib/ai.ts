import { modelDto, type Model } from "@attainment/contracts/ai";

export interface AiClient {
  list(signal: AbortSignal): Promise<Model[]>;
}

export const httpAi: AiClient = {
  async list(signal) {
    const response = await fetch("/api/ai", { signal });
    if (!response.ok) throw new Error("AI catalog request failed");
    return modelDto.array().parse(await response.json());
  },
};
