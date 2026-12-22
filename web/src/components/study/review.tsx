import { useEffect, useRef, useState } from "react";
import type { StudyCard } from "@attainment/contracts/cards";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { useStudyWrite } from "@/lib/study";

const ratings = ["Otra vez", "Difícil", "Bien", "Fácil"];
const format = new Intl.DateTimeFormat("es", { dateStyle: "medium", timeStyle: "short" });

function interval(ms: number) {
  return ms < 3600000 ? Math.round(ms / 60000) + " min" :
    ms < 86400000 ? Math.round(ms / 3600000) + " h" : Math.round(ms / 86400000) + " d";
}

export function status(card: StudyCard) {
  return card.suspended ? "Suspendida" : !card.due ? "Nueva" : "Próximo repaso · " + format.format(card.due);
}

type Session = { queue: StudyCard[]; free: boolean; index: number; undo?: StudyCard; grades: number[] };

export function Review({ cards, write }: { cards: StudyCard[]; write: ReturnType<typeof useStudyWrite<StudyCard>> }) {
  const [now, tick] = useState(Date.now);
  const [session, set] = useState<Session>();
  const [shown, show] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const start = useRef<HTMLButtonElement>(null);
  const enabled = cards.filter(c => !c.suspended).sort((a, b) => (a.due || Infinity) - (b.due || Infinity));
  const due = enabled.filter(c => c.due <= now);
  const next = enabled.find(c => c.due > now);

  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 10000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (session) {
      panel.current?.focus({ preventScroll: true });
      panel.current?.scrollIntoView({ block: "center" });
    }
  }, [session, shown]);

  function begin(free: boolean) {
    show(false);
    set({ free, queue: free ? enabled : due, index: 0, grades: [] });
  }
  if (!session) return <Card className="flex flex-wrap items-center justify-between gap-4">
    <div>
      <p className="font-semibold">Pendientes · {due.length}<span className="ml-4">Nuevas · {due.filter(c => !c.reviews).length}</span></p>
      <p className="text-sm text-muted-foreground">{next ? status(next) : "Repetición espaciada con FSRS"}</p>
    </div>
    <div className="flex flex-wrap gap-2">
      <Button ref={start} disabled={!due.length || write.isPending} onClick={() => begin(false)}>Repasar ahora</Button>
      <Button variant="outline" disabled={!enabled.length || write.isPending} onClick={() => begin(true)}>Práctica libre</Button>
    </div>
  </Card>;

  const { queue, index, free, undo, grades } = session;
  const card = queue[index];
  function advance(grade: number) {
    if (write.isPending || !session || !card || !shown) return;
    if (free) {
      show(false);
      set({ ...session, index: index + 1 });
      return;
    }
    write.mutate({ path: "/" + card.id, data: { action: "grade", version: card.version, grade } }, {
      onSuccess(result) {
        if (typeof result === "string") return;
        show(false);
        tick(Date.now());
        set({ queue, index: index + 1, free, undo: result[0], grades: [...grades, grade] });
      },
    });
  }

  return <Card ref={panel} tabIndex={-1} role="region" aria-label="Sesión de tarjetas"
    className="space-y-5 p-6 text-center focus:outline-primary"
    onKeyDown={event => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.repeat || !card) return;
      if (event.key === " " && !shown && event.target === panel.current) { event.preventDefault(); show(true); }
      if (/^[1-4]$/.test(event.key) && !free && shown) advance(Number(event.key));
    }}>
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
      <span>{free ? "Práctica libre · sin cambiar fechas" : "Repaso"} · {Math.min(index + 1, queue.length)} de {queue.length}</span>
      <Button variant="ghost" disabled={write.isPending} onClick={() => {
        set(undefined); tick(Date.now()); requestAnimationFrame(() => start.current?.focus());
      }}>Cerrar sesión de estudio</Button>
    </div>
    <progress className="h-1.5 w-full accent-primary" aria-label="Tarjetas repasadas" value={index} max={queue.length} />
    {card ? <>
      <h3 className="mx-auto max-w-prose py-4 font-serif text-3xl">{card.front}</h3>
      {shown ? <>
        <div className="space-y-4 border-t py-4" aria-live="polite">
          <p className="whitespace-pre-wrap text-lg">{card.back}</p>
          {!!card.page && <p className="text-sm text-muted-foreground">{card.document} · Pág. {card.page} · «{card.quote}»</p>}
        </div>
        {free ? <Button onClick={() => advance(0)}>Siguiente</Button> :
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {ratings.map((label, i) => <Button key={label} variant={i === 2 ? "default" : "outline"}
              disabled={write.isPending} onClick={() => advance(i + 1)} className="flex-col gap-1 py-3">
              {i + 1} · {label}<span className="text-xs font-normal">{interval(card.intervals[i])}</span>
            </Button>)}
          </div>}
      </> : <Button onClick={() => show(true)}>Mostrar respuesta · Espacio</Button>}
    </> : <div role="status" className="space-y-3">
      <h3 className="text-xl font-semibold">Sesión completada</h3>
      <p>{index} {index === 1 ? "tarjeta repasada" : "tarjetas repasadas"}</p>
      {!free && <p>{ratings.map((label, i) => label + " " + grades.filter(g => g === i + 1).length).join(" · ")}</p>}
      {next && <p>{status(next)}</p>}
    </div>}
    {undo && <Button variant="ghost" disabled={write.isPending}
      onClick={() => write.mutate({ path: "/" + undo.id, data: { action: "undo", version: undo.version } }, {
        onSuccess(result) {
          if (typeof result === "string") return;
          show(false);
          set({ queue: queue.map(c => c.id === undo.id ? result[0] : c), index: index - 1, free, grades: grades.slice(0, -1) });
        },
      })}>Deshacer última valoración</Button>}
  </Card>;
}
