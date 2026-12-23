import { useEffect, useRef, useState } from "react";
import { Link, useRouter } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import type { Selection } from "@attainment/contracts/ai";
import { documentKey, type DocumentLocation } from "@/lib/document-cache";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ModelSelect, useModels } from "@/components/ai-model";

type Props = {
  location: DocumentLocation; label: string;
  generate: (input: Selection, signal: AbortSignal) => Promise<void>;
};

export function Generator({ location, label, generate }: Props) {
  const client = useRouter().options.context.documents;
  const docs = useQuery({
    queryKey: documentKey(location), queryFn: ({ signal }) => client.list(location, signal), retry: false,
  });
  const available = docs.data?.filter(doc => !doc.deletionPending) ?? [];
  const [id, select] = useState("");
  const doc = available.find(d => d.id === id) ?? available[0];
  const models = useModels();
  const [consent, authorize] = useState("");
  const controller = useRef<AbortController | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const permission = JSON.stringify([doc?.id, models.selected?.provider, models.selected?.model]);
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => authorize(""), [permission]);
  if (!doc) return <p className="text-sm text-muted-foreground">Necesitas un PDF disponible en esta unidad.</p>;

  return <Card className="space-y-4">
    <fieldset disabled={pending} className="min-w-0"><ModelSelect state={models} onChange={() => authorize("")} /></fieldset>
    {models.query.isSuccess && !models.models.length && <Link className="text-sm text-primary underline" to="/ajustes" hash="openai">Configurar OpenAI en Ajustes</Link>}
    <form className="space-y-4" onSubmit={async event => {
      event.preventDefault();
      if (controller.current || !models.selected) return;
      const fields = new FormData(event.currentTarget);
      const current = new AbortController();
      controller.current = current;
      setPending(true);
      setError("");
      try {
        await generate({ ...models.selected, documentId: doc.id, first: Number(fields.get("first")),
          last: Number(fields.get("last")), count: Number(fields.get("count")), consent: fields.has("consent") }, current.signal);
      } catch (e) {
        if (!current.signal.aborted) setError(e instanceof Error ? e.message : "Error al generar.");
      } finally {
        controller.current = null;
        setPending(false);
        authorize("");
      }
    }}>
      <fieldset disabled={pending} className="min-w-0 space-y-3 text-sm font-medium">
        <label className="block">Documento
          <select className="mt-1 block w-full rounded-md border border-input bg-card p-2" value={doc.id}
            onChange={event => { authorize(""); select(event.target.value); }}>
            {available.map(d => <option key={d.id} value={d.id}>{d.name} · {d.pageCount} pág.</option>)}
          </select>
        </label>
        <div className="grid gap-3 sm:grid-cols-3" key={doc.id} onChange={() => authorize("")}>
          <label>Desde la página<Input name="first" type="number" defaultValue={1} min={1} max={doc.pageCount} required /></label>
          <label>Hasta la página<Input name="last" type="number" defaultValue={Math.min(doc.pageCount, 3)} min={1} max={doc.pageCount} required /></label>
          <label>Cantidad (1–8)<Input name="count" type="number" defaultValue={3} min={1} max={8} required /></label>
        </div>
        <p className="font-normal text-muted-foreground">Máximo 12 000 caracteres por generación. La IA puede cometer errores.</p>
        {models.selected?.provider === "openai" && <label key={doc.id + models.selected.model} className="flex items-start gap-2">
          <input type="checkbox" name="consent" checked={consent === permission} onChange={event => authorize(event.target.checked ? permission : "")} required className="mt-1" />
          Autorizo enviar el texto de estas páginas a OpenAI. Puede tener coste.
        </label>}
        <Button type="submit" disabled={!models.selected || models.query.isError}><Sparkles /> {pending ? "Generando…" : label}</Button>
      </fieldset>
      {pending && <Button type="button" variant="outline" onClick={() => controller.current?.abort()}>Cancelar generación</Button>}
      {error && <p role="alert" className="text-destructive">{error}</p>}
    </form>
  </Card>;
}
