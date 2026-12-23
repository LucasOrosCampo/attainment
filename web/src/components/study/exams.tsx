import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { ClipboardCheck } from "lucide-react";
import { examDto, resultDto, type Exam, type Result } from "@attainment/contracts/exams";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { DocumentLocation } from "@/lib/document-cache";
import { useStudyWrite } from "@/lib/study";
import { request, unitUrl } from "@/lib/study-http";
import {
  finishExamSubmission, forgetExamSubmission, pendingExamSubmissions, rememberExamSubmission, type ExamSubmission,
} from "@/lib/exam-submission";
import { Generator } from "./generator";

const time = new Intl.DateTimeFormat("es", { dateStyle: "medium", timeStyle: "short" });
const list = examDto.array();
const attemptPath = (url: string, examId: string) => url + "/" + examId + "/attempts";
type ActiveExam = { exam: Exam; attempt?: string; pending?: ExamSubmission };

async function update(cache: QueryClient, url: string, change: (previous: Exam[]) => Exam[]) {
  await cache.cancelQueries({ queryKey: [url] });
  cache.setQueryData<Exam[]>([url], previous => previous && change(previous));
  void cache.invalidateQueries({ queryKey: [url] });
  void cache.invalidateQueries({ queryKey: ["practice", "exams"] });
}

export function Exams({ location }: { location: DocumentLocation }) {
  const url = unitUrl(location) + "/exams";
  const cache = useQueryClient();
  const query = useQuery({ queryKey: [url], queryFn: async ({ signal }) =>
    list.parse(await request(url, "GET", undefined, signal)) });
  const write = useStudyWrite<Exam, Exam>([url], async exam => {
    await request(url + "/" + encodeURIComponent(exam.id), "DELETE");
    const path = attemptPath(url, exam.id);
    for (const draft of pendingExamSubmissions(path, exam.items.length)) forgetExamSubmission(path, draft.id);
    return exam.id;
  });
  const [creating, create] = useState(false);
  const retry = useRef<{ id: string; input: string } | null>(null);
  const [active, open] = useState<ActiveExam>();

  return <section id="examenes" className="space-y-4 [overflow-wrap:anywhere]">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-xl font-semibold">Exámenes QCM</h2>
      {!active && <Button variant="outline" onClick={() => {
        if (!creating) retry.current = null;
        create(!creating);
      }}>
        <ClipboardCheck /> {creating ? "Cerrar generador" : "Nuevo examen"}
      </Button>}
    </header>
    {query.isError && <Button variant="outline" onClick={() => query.refetch()}>Reintentar carga de exámenes</Button>}
    {write.error && <p role="alert">{write.error.message}</p>}
    {creating && <Generator location={location} label="Generar examen" generate={async (selection, signal) => {
      const input = JSON.stringify(selection);
      if (retry.current?.input !== input) retry.current = { id: crypto.randomUUID(), input };
      const { id } = retry.current;
      try {
        const exam = examDto.parse(await request(url, "POST", { id, selection }, signal));
        await update(cache, url, rows => rows.some(row => row.id === id) ? rows : [exam, ...rows]);
        if (signal.aborted) return;
        retry.current = null;
        create(false);
        open({ exam });
      } catch (error) {
        void cache.invalidateQueries({ queryKey: [url] });
        throw error;
      }
    }} />}
    {active && <Paper {...active} url={url} close={() => open(undefined)} />}
    {!active && !creating && query.data?.map(exam => {
      const drafts = pendingExamSubmissions(attemptPath(url, exam.id), exam.items.length);
      return <Card key={exam.id} className="space-y-3">
        <h3 className="font-semibold">{exam.document} · {time.format(exam.created)}</h3>
        <p className="text-sm text-muted-foreground">{exam.items.length} {exam.items.length === 1 ? "pregunta" : "preguntas"} · {exam.attempts.length} {exam.attempts.length === 1 ? "intento" : "intentos"}</p>
        <div className="flex flex-wrap gap-2">
          {drafts.length ? drafts.map((pending, index) => <Button key={pending.id} disabled={write.isPending}
            onClick={() => open({ exam, pending })}>
            {drafts.length === 1 ? "Recuperar entrega" : `Recuperar entrega ${index + 1}`}
          </Button>) : <Button disabled={write.isPending} onClick={() => open({ exam })}>
            {exam.attempts.length ? "Volver a intentar" : "Empezar examen"}
          </Button>}
          <Button variant="ghost" disabled={write.isPending} onClick={() => {
            if (confirm("¿Eliminar el examen y todos sus intentos?")) write.mutate(exam);
          }}>Eliminar examen</Button>
        </div>
        {!!exam.attempts.length && <details>
          <summary className="cursor-pointer">Historial de intentos</summary>
          {exam.attempts.map(a => <div key={a.id}>
            <Button variant="ghost" onClick={() => open({ exam, attempt: a.id })}>
              {time.format(a.submitted)} · {a.score}/{exam.items.length} · Revisar
            </Button>
          </div>)}
        </details>}
      </Card>;
    })}
    {!creating && !active && query.data?.length === 0 &&
      <p className="text-sm text-muted-foreground">Crea un cuestionario a partir de las páginas de un PDF de esta unidad.</p>}
  </section>;
}

function Paper({ exam, attempt, pending, url, close }: ActiveExam & { url: string; close: () => void }) {
  const path = attemptPath(url, exam.id);
  const cache = useQueryClient();
  const heading = useRef<HTMLHeadingElement>(null);
  const [answers, answer] = useState<number[]>(() => pending ? [...pending.answers] : exam.items.map(() => -1));
  const [submission, setSubmission] = useState(pending);
  const [stored, setStored] = useState(true);
  const [marked, mark] = useState<Result>();
  const history = useQuery({
    enabled: !!attempt, queryKey: [url, exam.id, attempt],
    queryFn: async ({ signal }) => resultDto.parse(await request(path + "/" + attempt, "GET", undefined, signal)),
  });
  const result = marked ?? history.data;
  const submit = useMutation({
    mutationFn: ({ snapshot, recover }: { snapshot: ExamSubmission; recover: boolean }) =>
      finishExamSubmission(path, snapshot, recover),
    async onSuccess(result) {
      const { id, score, submitted } = result;
      forgetExamSubmission(path, id);
      await update(cache, url, rows => rows.map(row => row.id !== exam.id || row.attempts.some(a => a.id === id)
        ? row : { ...row, attempts: [{ id, score, submitted }, ...row.attempts] }));
      mark(result);
    },
    onError() { void cache.invalidateQueries({ queryKey: [url] }); },
  });
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: "start" });
  }, [result]);
  const count = answers.filter(a => a >= 0).length;
  return <Card className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h3 tabIndex={-1} ref={heading} className="scroll-mt-8 text-xl font-semibold">
        {result ? "Resultado · " + result.score + "/" + exam.items.length : exam.document}
      </h3>
      <Button variant="outline" onClick={() => {
        if (result || submission || !count || confirm("¿Salir sin guardar las respuestas?")) close();
      }}>Volver a exámenes</Button>
    </div>
    {attempt && !result ? history.isError ?
      <Button onClick={() => history.refetch()}>Reintentar revisión</Button> : <p role="status">Cargando intento…</p> :
      <form className="space-y-6" onSubmit={event => {
        event.preventDefault();
        if (result || submit.isPending) return;
        if (submission) {
          submit.mutate({ snapshot: submission, recover: true });
        } else if (count === exam.items.length) {
          const snapshot = { id: crypto.randomUUID(), answers: [...answers] };
          setStored(rememberExamSubmission(path, snapshot));
          setSubmission(snapshot);
          submit.mutate({ snapshot, recover: false });
        }
      }}>
        {!result && <p role="status">Respondidas · {count} de {exam.items.length}. Una respuesta por pregunta</p>}
        {exam.items.map((item, index) => {
          const selected = result?.answers[index] ?? submission?.answers[index] ?? answers[index];
          const feedback = result?.items[index];
          return <fieldset key={index} disabled={!!result || !!submission} className="min-w-0 space-y-3">
            <legend className="mb-3 font-semibold">{index + 1}. {item.question}</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {item.options.map((option, i) => <label key={i}
                className="flex min-h-12 items-center gap-3 rounded-lg border p-3 has-checked:border-primary has-checked:bg-accent">
                <input type="radio" name={"item-" + index} required checked={selected === i}
                  className="size-4 shrink-0 accent-primary"
                  onChange={() => answer(answers.map((a, j) => j === index ? i : a))} />
                <span>{option}</span>
              </label>)}
            </div>
            {feedback && <div className="space-y-2 rounded-lg bg-muted p-4">
              <strong>{selected === feedback.correct ? "Correcta" : "Incorrecta"} · {item.options[feedback.correct]}</strong>
              <p>{feedback.explanation}</p>
              <p className="text-sm text-muted-foreground">{exam.document} · Pág. {feedback.page} · «{feedback.quote}»</p>
            </div>}
          </fieldset>;
        })}
        {submit.error && <p role="alert">No se pudo confirmar la entrega. Puedes recuperarla con las mismas respuestas.</p>}
        {!result && !stored && <p role="alert">El navegador no pudo guardar esta entrega. Mantenlo abierto para poder recuperarla.</p>}
        {!result && <Button type="submit" disabled={count !== exam.items.length || submit.isPending}>
          {submit.isPending ? "Comprobando entrega…" : submission ? "Recuperar entrega" : "Corregir examen"}
        </Button>}
      </form>}
  </Card>;
}
