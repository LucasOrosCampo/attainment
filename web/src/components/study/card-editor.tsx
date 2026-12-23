import { useState } from "react";
import { manual, type StudyCard } from "@attainment/contracts/cards";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CardConflict, MissingCard } from "@/lib/cards";

type Draft = Pick<StudyCard, "id" | "front" | "back">;
export type EditStart = Draft & { version?: number };

type Props = {
  initial: EditStart;
  current?: StudyCard;
  busy: boolean;
  refresh: () => Promise<unknown>;
  save: (draft: Draft, version?: number) => Promise<unknown>;
  close: () => void;
};

export function CardEditor({ initial, current, busy, refresh, save, close }: Props) {
  const [base, setBase] = useState(initial);
  const [draft, setDraft] = useState<Draft>(() => ({ id: initial.id, front: initial.front, back: initial.back }));
  const [error, setError] = useState<Error>();
  const [refreshing, setRefreshing] = useState(false);
  const newer = base.version !== undefined && current && current.version > base.version ? current : undefined;
  const missing = base.version !== undefined && (!current || error instanceof MissingCard);
  const conflict = !!newer || error instanceof CardConflict;
  const pending = busy || refreshing;

  async function reload() {
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      setRefreshing(false);
    }
  }

  return <Card>
    <form className="space-y-3" onSubmit={async event => {
      event.preventDefault();
      if (pending || conflict || missing) return;
      const parsed = manual.safeParse(draft);
      if (!parsed.success) return;
      setError(undefined);
      try {
        await save(parsed.data, base.version);
        close();
      } catch (reason) {
        setError(reason instanceof Error ? reason : new Error("No se pudo guardar la tarjeta."));
        if (reason instanceof CardConflict || reason instanceof MissingCard) await reload();
      }
    }}>
      {(["front", "back"] as const).map(field => <label key={field} className="block">
        {field === "front" ? "Pregunta" : "Respuesta"}
        <textarea name={field} autoFocus={field === "front"} required maxLength={field === "front" ? 300 : 800}
          value={draft[field]} disabled={busy} className="block w-full rounded-md border border-input p-2"
          onChange={event => {
            const value = event.target.value;
            event.target.setCustomValidity(value.trim() ? "" : "Escribe un texto.");
            setDraft(previous => ({ ...previous, [field]: value }));
          }} />
      </label>)}
      {missing ? <p role="alert">La tarjeta ya no está disponible. Puedes copiar tu borrador antes de cerrar.</p> :
        conflict ? <div className="space-y-2 rounded-md border p-3">
          <p role="alert">La tarjeta cambió mientras la editabas. Tu borrador se conserva.</p>
          {newer ? <>
            <p className="font-semibold">Versión guardada</p>
            <p className="whitespace-pre-wrap">{newer.front}</p>
            <p className="whitespace-pre-wrap">{newer.back}</p>
            <p className="text-sm text-muted-foreground">
              Al usar esta versión como base, se mantienen los campos que editaste y se actualizan los demás.
            </p>
            <Button type="button" variant="outline" disabled={pending} onClick={() => {
              setDraft(previous => ({
                id: previous.id,
                front: previous.front === base.front ? newer.front : previous.front,
                back: previous.back === base.back ? newer.back : previous.back,
              }));
              setBase({ id: newer.id, version: newer.version, front: newer.front, back: newer.back });
              setError(undefined);
            }}>Usar versión guardada como base</Button>
          </> : <Button type="button" variant="outline" disabled={pending} onClick={() => void reload()}>
            {refreshing ? "Actualizando…" : "Actualizar versión guardada"}
          </Button>}
        </div> : error && <p role="alert">{error.message}</p>}
      <Button disabled={pending || missing || conflict}>Guardar tarjeta</Button>
      <Button type="button" variant="ghost" disabled={pending} onClick={close}>Cancelar</Button>
    </form>
  </Card>;
}
