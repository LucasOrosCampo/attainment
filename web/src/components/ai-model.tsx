import { useQuery } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import type { Model } from "@attainment/contracts/ai";
import { usePreferences } from "@/preferences";

const id = (m: Model) => m.provider + "/" + m.model;

export function useModels() {
  const client = useRouter().options.context.ai;
  const { preferredModel, setPreferredModel } = usePreferences();
  const query = useQuery({
    queryKey: ["ai", "models"],
    queryFn: ({ signal }) => client.list(signal),
  });
  const models = query.data ?? [];
  const selected = models.find(m => id(m) === preferredModel);
  return { query, models, selected, preferredModel, choose: setPreferredModel };
}

export function ModelSelect({ state, onChange }: { state: ReturnType<typeof useModels>; onChange?: () => void }) {
  const { query, models, selected, preferredModel, choose } = state;
  if (query.isPending) return <p role="status">Cargando modelos…</p>;
  if (query.isError) return <button type="button" onClick={() => query.refetch()}>Reintentar carga de modelos</button>;
  if (!models.length) return <p>Este servidor no tiene modelos de IA configurados.</p>;
  return (
    <div>
      <label className="block text-sm font-medium">Modelo de IA
        <select className="mt-1 block w-full rounded-md border border-input bg-card p-2" value={selected ? id(selected) : ""}
          onChange={event => {
            onChange?.();
            choose(event.target.value);
          }}>
          <option value="" disabled>Elige un modelo</option>
          {models.map(m => <option key={id(m)} value={id(m)}>
            {m.provider === "ollama" ? "Ollama · local" : "OpenAI · externo"} · {m.model}
          </option>)}
        </select>
      </label>
      {preferredModel && !selected && (
        <p className="mt-2 text-sm text-muted-foreground" role="status">
          El modelo guardado ya no está disponible. Elige otro modelo.
        </p>
      )}
    </div>
  );
}
