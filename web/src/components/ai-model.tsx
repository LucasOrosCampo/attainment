import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { modelDto, type Model } from "@attainment/contracts/ai";

const key = "attainment:ai:model";
const id = (m: Model) => m.provider + "/" + m.model;

export function useModels() {
  const [preferred, choose] = useState(() => {
    try { return localStorage.getItem(key); } catch { return null; }
  });
  const query = useQuery({
    queryKey: ["ai", "models"],
    async queryFn({ signal }) {
      const response = await fetch("/api/ai", { signal });
      if (!response.ok) throw new Error();
      return modelDto.array().parse(await response.json());
    },
  });
  const models = query.data ?? [];
  const selected = models.find(m => id(m) === preferred) ?? models[0];
  return { query, models, selected, choose };
}

export function ModelSelect({ state, persist = false }: { state: ReturnType<typeof useModels>; persist?: boolean }) {
  const { query, models, selected, choose } = state;
  if (query.isPending) return <p role="status">Cargando modelos…</p>;
  if (query.isError) return <button type="button" onClick={() => query.refetch()}>Reintentar carga de modelos</button>;
  if (!selected) return <p>Este servidor no tiene modelos de IA configurados.</p>;
  return <label className="block text-sm font-medium">Modelo de IA
    <select className="mt-1 block w-full rounded-md border border-input bg-card p-2" value={id(selected)}
      onChange={event => {
        choose(event.target.value);
        if (persist) {
          try { localStorage.setItem(key, event.target.value); } catch { /* Session only */ }
        }
      }}>
      {models.map(m => <option key={id(m)} value={id(m)}>
        {m.provider === "ollama" ? "Ollama · local" : "OpenAI · externo"} · {m.model}
      </option>)}
    </select>
  </label>;
}
