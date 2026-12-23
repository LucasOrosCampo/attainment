import { useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Layers } from "lucide-react";
import { saveCards, type Batch, type StudyCard } from "@attainment/contracts/cards";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { DocumentLocation } from "@/lib/document-cache";
import { cardKey } from "@/lib/cards";
import { useStudyWrite } from "@/lib/study";
import { downloadDeck } from "@/lib/anki";
import { Generator } from "./generator";

type Write = { batch: Batch } | { remove: string };

export function Cards({ location, title }: { location: DocumentLocation; title: string }) {
  const client = useRouter().options.context.cards;
  const key = cardKey(location);
  const query = useQuery({ queryKey: key, queryFn: ({ signal }) => client.list(location, signal) });
  const cards = query.data ?? [];
  const write = useStudyWrite<StudyCard, Write>(key, async action => {
    if ("batch" in action) return client.save(location, action.batch);
    await client.remove(location, action.remove);
    return action.remove;
  });
  const [creating, create] = useState(false);
  const [batch, preview] = useState<Batch>();
  const valid = saveCards.safeParse(batch);

  return <section id="tarjetas" className="space-y-4 [overflow-wrap:anywhere]">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-xl font-semibold">Tarjetas de memoria · {cards.length}</h2>
      <div className="flex flex-wrap gap-2">
        {!!cards.length && <Button variant="outline" onClick={() => downloadDeck(cards, title)}><Download /> Exportar a Anki</Button>}
        <Button variant="outline" disabled={write.isPending} onClick={() => { create(!creating); preview(undefined); }}>
          <Layers /> {creating ? "Descartar" : "Crear con IA"}
        </Button>
      </div>
    </header>
    {query.isError && <Button variant="outline" onClick={() => query.refetch()}>Reintentar carga de tarjetas</Button>}
    {write.error && <p role="alert">{write.error.message}</p>}
    {creating && !batch && <Generator location={location} label="Generar tarjetas" generate={async (selection, signal) => {
      const result = await client.preview(location, selection, signal);
      if (!signal.aborted) preview({ documentId: selection.documentId, cards: result.map(card => ({ ...card, id: crypto.randomUUID() })) });
    }} />}
    {batch && <Card className="space-y-4">
      <h3 className="font-semibold">Revisa las tarjetas antes de guardarlas</h3>
      {batch.cards.map((card, i) => <fieldset disabled={write.isPending} key={card.id} className="space-y-2 border-t pt-3">
        <legend className="text-sm text-muted-foreground">Pág. {card.page} · «{card.quote}»</legend>
        {(["front", "back"] as const).map(side => <label key={side} className="block text-sm font-medium">
          {side === "front" ? "Pregunta" : "Respuesta"}
          <textarea value={card[side]} maxLength={side === "front" ? 300 : 800} className="block w-full rounded-md border border-input p-2"
            onChange={event => preview({ ...batch, cards: batch.cards.map((c, j) =>
              j === i ? { ...c, [side]: event.target.value } : c) })} />
        </label>)}
        <Button variant="ghost" onClick={() => preview(batch.cards.length > 1 ?
          { ...batch, cards: batch.cards.filter(c => c.id !== card.id) } : undefined)}>Quitar</Button>
      </fieldset>)}
      <Button disabled={write.isPending || !valid.success} onClick={() => {
        if (!valid.success) return;
        write.mutate({ batch: valid.data }, {
          onSuccess() { preview(undefined); create(false); },
        });
      }}>Guardar tarjetas</Button>
    </Card>}
    {!!cards.length && <details className="rounded-lg border bg-card p-4">
      <summary className="cursor-pointer font-semibold">Ver tarjetas guardadas</summary>
      {cards.map(card => <article key={card.id} className="mt-4 space-y-2 border-t pt-4">
        <h3 className="font-semibold">{card.front}</h3>
        <p>{card.back}</p>
        <p className="text-sm text-muted-foreground">{card.document} · Pág. {card.page} · «{card.quote}»</p>
        <Button variant="ghost" disabled={write.isPending} onClick={() => {
          if (confirm("¿Eliminar esta tarjeta?")) write.mutate({ remove: card.id });
        }}>Eliminar tarjeta</Button>
      </article>)}
    </details>}
  </section>;
}
