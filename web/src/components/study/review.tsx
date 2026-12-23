import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { CardChange, StudyCard } from "@attainment/contracts/cards";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cardKey, CardConflict, MissingCard, type CardClient } from "@/lib/cards";
import type { DocumentLocation } from "@/lib/document-cache";

const ratings = ["Otra vez", "Difícil", "Bien", "Fácil"];
const grades = [1, 2, 3, 4] as const;
type Grade = typeof grades[number];
const format = new Intl.DateTimeFormat("es", { dateStyle: "medium", timeStyle: "short" });

function interval(ms: number) {
  return ms < 3600000 ? Math.round(ms / 60000) + " min" :
    ms < 86400000 ? Math.round(ms / 3600000) + " h" : Math.round(ms / 86400000) + " d";
}

export function status(card: StudyCard) {
  return card.suspended ? "Suspendida" : !card.due ? "Nueva" : "Próximo repaso · " + format.format(card.due);
}

type Version = Pick<StudyCard, "id" | "version">;
type Session = {
  queue: string[];
  free: boolean;
  index: number;
  skipped: number;
  grades: Grade[];
  undo?: Version;
};

type Props = {
  cards: StudyCard[];
  location: DocumentLocation;
  client: CardClient;
  busy: boolean;
  change: (id: string, change: CardChange) => Promise<StudyCard>;
  refresh: () => Promise<boolean>;
  reconcile: (card: StudyCard) => void;
};

export function Review({ cards, location, client, busy, change, refresh, reconcile }: Props) {
  const [now, tick] = useState(Date.now);
  const [session, set] = useState<Session>();
  const [revealed, reveal] = useState<Version>();
  const [notice, setNotice] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const start = useRef<HTMLButtonElement>(null);
  const cardsById = useMemo(() => new Map(cards.map(card => [card.id, card])), [cards]);
  const enabled = useMemo(() => cards.filter(c => !c.suspended).sort((a, b) => (a.due || Infinity) - (b.due || Infinity)), [cards]);
  const due = enabled.filter(c => c.due <= now);
  const next = enabled.find(c => c.due > now);
  const id = session?.queue[session.index];
  const card = id ? cardsById.get(id) : undefined;

  const estimate = useQuery({
    queryKey: [...cardKey(location), "estimate", card?.id, card?.version],
    enabled: !!card && !session?.free && !card.suspended && !blocked,
    queryFn: ({ signal }) => client.estimate(location, id!, signal),
    refetchInterval: 60_000,
    retry: (count, error) => !(error instanceof MissingCard) && count < 1,
  });
  const latest = estimate.data?.card;
  useEffect(() => {
    if (latest && card && latest.version > card.version) reconcile(latest);
  }, [latest, card, reconcile]);

  const shown = !!card && revealed?.id === card.id && revealed.version === card.version;
  const intervals = latest?.version === card?.version ? estimate.data?.intervals : undefined;
  const unavailable = !!id && (!card || card.suspended || (!session?.free && (
    card.due > now || intervals === null || estimate.error instanceof MissingCard
  )));
  const pending = busy || refreshing;
  const canReveal = !!card && !unavailable && !blocked && !pending;

  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 10000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (session) {
      panel.current?.focus({ preventScroll: true });
      panel.current?.scrollIntoView({ block: "center" });
    }
  }, [session, card?.version, shown]);

  function begin(free: boolean) {
    reveal(undefined);
    setBlocked(false);
    setNotice("");
    set({ free, queue: (free ? enabled : due).map(card => card.id), index: 0, skipped: 0, grades: [] });
  }

  if (!session) {
    if (!cards.length) return null;
    return <Card className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <p className="font-semibold">{due.length} pendientes · {due.filter(c => !c.reviews).length} nuevas</p>
        <p className="text-sm text-muted-foreground">{next ? status(next) : "Repetición espaciada con FSRS"}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button ref={start} disabled={!due.length || pending} onClick={() => begin(false)}>Repasar ahora</Button>
        <Button variant="outline" disabled={!enabled.length || pending} onClick={() => begin(true)}>Práctica libre</Button>
      </div>
    </Card>;
  }

  const { queue, index, free, undo, skipped } = session;
  const total = queue.length + skipped;
  const processed = index + skipped;
  const currentSession = session;
  function showAnswer() {
    if (canReveal && card) reveal({ id: card.id, version: card.version });
  }

  async function reload() {
    reveal(undefined);
    setRefreshing(true);
    setBlocked(true);
    try {
      if (await refresh()) setBlocked(false);
    } finally {
      setRefreshing(false);
    }
  }

  async function recover(error: unknown, undoing = false) {
    if (error instanceof CardConflict || error instanceof MissingCard) {
      setNotice(undoing
        ? "La tarjeta cambió y ya no se puede deshacer esa valoración."
        : "La tarjeta cambió durante el repaso. Vuelve a mostrar la respuesta antes de valorar.");
      if (undoing) set({ ...currentSession, undo: undefined });
      await reload();
    } else {
      setNotice(error instanceof Error ? error.message : "No se pudo completar la operación.");
    }
  }

  function advance(grade?: Grade, saved?: StudyCard) {
    reveal(undefined);
    setBlocked(false);
    setNotice("");
    set({
      ...currentSession,
      index: index + 1,
      grades: grade === undefined ? currentSession.grades : [...currentSession.grades, grade],
      undo: saved && { id: saved.id, version: saved.version },
    });
  }

  function skip() {
    reveal(undefined);
    setBlocked(false);
    setNotice("");
    set({ ...currentSession, queue: queue.filter((_, position) => position !== index), skipped: skipped + 1 });
  }

  async function rate(grade: Grade) {
    if (!card || !canReveal || !shown || !intervals || estimate.isError || estimate.isFetching) return;
    try {
      const saved = await change(card.id, { action: "grade", version: card.version, grade });
      tick(Date.now());
      advance(grade, saved);
    } catch (error) {
      await recover(error);
    }
  }

  async function undoReview() {
    if (!undo || pending) return;
    try {
      await change(undo.id, { action: "undo", version: undo.version });
      reveal(undefined);
      setBlocked(false);
      setNotice("");
      set({
        ...currentSession, undo: undefined, index: index - 1,
        grades: currentSession.grades.slice(0, -1),
      });
    } catch (error) {
      await recover(error, true);
    }
  }

  return <Card ref={panel} tabIndex={-1} role="region" aria-label="Sesión de tarjetas"
    className="space-y-5 p-6 text-center focus:outline-primary"
    onKeyDown={event => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.repeat || !card) return;
      if (event.key === " " && !shown && event.target === panel.current) { event.preventDefault(); showAnswer(); }
      const grade = grades.find(grade => String(grade) === event.key);
      if (grade && !free && shown) void rate(grade);
    }}>
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
      <span>{free ? "Práctica libre · sin cambiar fechas" : "Repaso"} · {Math.min(processed + 1, total)} de {total}</span>
      <Button variant="ghost" disabled={pending} onClick={() => {
        set(undefined); tick(Date.now()); requestAnimationFrame(() => start.current?.focus());
      }}>Cerrar sesión de estudio</Button>
    </div>
    <progress className="h-1.5 w-full accent-primary" aria-label="Tarjetas procesadas" value={processed} max={total} />
    {notice && <p role="status">{notice}</p>}
    {blocked && <Button variant="outline" disabled={pending} onClick={() => void reload()}>Actualizar tarjetas</Button>}
    {id ? <>
      {unavailable || !card ? <p role="status">Esta tarjeta ya no está disponible para esta sesión.</p> : <>
        <h3 className="mx-auto max-w-prose py-4 font-serif text-3xl">{card.front}</h3>
        {shown && !blocked ? <>
          <div className="space-y-4 border-t py-4" aria-live="polite">
            <p className="whitespace-pre-wrap text-lg">{card.back}</p>
            {!!card.page && <p className="text-sm text-muted-foreground">{card.document} · Pág. {card.page} · «{card.quote}»</p>}
          </div>
          {free ? <Button disabled={pending} onClick={() => advance()}>Siguiente</Button> :
            estimate.isError ? <Button variant="outline" onClick={() => void estimate.refetch()}>Reintentar estimación</Button> :
            intervals ? <>
              <p className="text-sm text-muted-foreground">Intervalos estimados. Se calculan de nuevo al guardar la valoración.</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {grades.map((grade, i) => <Button key={grade} variant={grade === 3 ? "default" : "outline"}
                  disabled={pending || estimate.isFetching} onClick={() => void rate(grade)} className="flex-col gap-1 py-3">
                  {grade} · {ratings[i]}<span className="text-xs font-normal">{interval(intervals[i])}</span>
                </Button>)}
              </div>
            </> : <p role="status">Calculando intervalos…</p>}
        </> : <Button disabled={!canReveal} onClick={showAnswer}>Mostrar respuesta · Espacio</Button>}
      </>}
      {(unavailable || blocked || estimate.isError) &&
        <Button variant="ghost" disabled={pending} onClick={skip}>Omitir tarjeta</Button>}
    </> : <div role="status" className="space-y-3">
      <h3 className="text-xl font-semibold">Sesión completada</h3>
      <p>{index} {index === 1 ? "tarjeta repasada" : "tarjetas repasadas"}</p>
      {skipped > 0 && <p>{skipped} {skipped === 1 ? "tarjeta omitida" : "tarjetas omitidas"}</p>}
      {!free && <p>{ratings.map((label, i) => label + " " + session.grades.filter(g => g === i + 1).length).join(" · ")}</p>}
      {next && <p>{status(next)}</p>}
    </div>}
    {undo && <Button variant="ghost" disabled={pending} onClick={() => void undoReview()}>Deshacer última valoración</Button>}
  </Card>;
}
