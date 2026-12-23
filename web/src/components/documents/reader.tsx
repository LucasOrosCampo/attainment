import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { skipToken, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Download, Minus, Plus, Search, X } from "lucide-react";
import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy, type RenderTask } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import type { DocumentDto } from "@attainment/contracts/documents";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { documentKey, type DocumentLocation } from "@/lib/document-cache";
import { pendingReadingPage, readingKey, resumeReadingPosition, saveReadingPosition, type Position } from "@/lib/reading-position";

GlobalWorkerOptions.workerSrc = workerUrl;
const assets = new URL("/assets/pdfjs/", window.location.origin).href;

function Page({ url, number, zoom }: { url: string; number: number; zoom: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy>();
  const [width, setWidth] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const observer = new ResizeObserver(entries => setWidth(entries[0].contentRect.width));
    observer.observe(box.current!);
    const task = getDocument({
      url, cMapUrl: assets + "cmaps/", cMapPacked: true, wasmUrl: assets + "wasm/",
      standardFontDataUrl: assets + "standard_fonts/", iccUrl: assets + "iccs/",
    });
    let active = true;
    task.promise.then(value => { if (active) setPdf(value); }, () => { if (active) setFailed(true); });
    return () => { active = false; observer.disconnect(); void task.destroy(); };
  }, [url]);

  useEffect(() => {
    if (!pdf || !width) return;
    const container = box.current!;
    let active = true;
    let render: RenderTask | undefined;
    setFailed(false);
    async function draw(documentPdf: PDFDocumentProxy) {
      const page = await documentPdf.getPage(number);
      if (!active) return;
      const base = page.getViewport({ scale: 1 });
      const cssWidth = Math.min(width, 900) * zoom / 100;
      const scale = Math.min(cssWidth * window.devicePixelRatio / base.width,
        6000 / Math.max(base.width, base.height), Math.sqrt(12_000_000 / (base.width * base.height)));
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      canvas.style.width = cssWidth + "px";
      canvas.className = "mx-auto max-w-none shadow-md";
      canvas.setAttribute("aria-label", "Página " + number);
      render = page.render({ canvas, viewport });
      await render.promise;
      if (active) {
        container.replaceChildren(canvas);
        container.scrollTo(0, 0);
        page.cleanup();
      }
    }
    void draw(pdf).catch(() => { if (active) setFailed(true); });
    return () => { active = false; render?.cancel(); container.replaceChildren(); };
  }, [pdf, number, width, zoom]);

  return (
    <div className="relative min-h-0 min-w-0 bg-slate-200 dark:bg-slate-950">
      {!pdf && !failed && <p role="status" className="p-6">Abriendo PDF…</p>}
      {failed && <p role="alert" className="p-6">No se pudo mostrar la página. Puedes descargar el original.</p>}
      <div ref={box} className="absolute inset-0 overflow-auto p-3 sm:p-6" tabIndex={0} aria-label="Página del PDF" />
    </div>
  );
}

function Highlight({ text, term }: { text: string; term: string }) {
  if (!term) return text;
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const parts = text.split(new RegExp("(" + escaped + ")", "iu"));
  return parts.map((part, i) => i % 2 ? <mark key={i} className="bg-amber-200 text-black">{part}</mark> : part);
}

export default function Reader({ location, doc, onClose }: {
  location: DocumentLocation; doc: DocumentDto; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const client = useRouter().options.context.documents;
  const url = client.file(location, doc.id);
  const text = useQuery({
    queryKey: [...documentKey(location), doc.id],
    queryFn: ({ signal }) => client.text(location, doc.id, signal),
    staleTime: Infinity, retry: false,
  });
  const cache = useQueryClient();
  const position = useQuery<Position | null>({ queryKey: readingKey(doc.id), queryFn: skipToken });
  const [number, setNumber] = useState(() => {
    const pending = pendingReadingPage(cache, doc.id);
    return pending && pending <= doc.pageCount ? pending : doc.lastPage;
  });
  useEffect(() => {
    resumeReadingPosition(cache, location, doc.id, doc.lastPage, doc.pageCount,
      lastPage => client.update(location, doc.id, { lastPage }));
  }, [cache, client, location.categoryId, location.unitId, doc.id, doc.lastPage, doc.pageCount]);
  function save(page: number) {
    saveReadingPosition(cache, location, doc.id, page, lastPage =>
      client.update(location, doc.id, { lastPage }));
  }
  const [zoom, setZoom] = useState(100);
  const extraction = useRef<HTMLParagraphElement>(null);
  const [input, setInput] = useState("");
  const term = input.trim();
  const matches = useMemo(() => {
    const needle = term.toLowerCase();
    return needle ? text.data?.flatMap((page, i) => page.text.toLowerCase().includes(needle) ? [i + 1] : []) ?? [] : [];
  }, [text.data, term]);
  const page = text.data?.[number - 1];
  useEffect(() => {
    extraction.current?.querySelector("mark")?.scrollIntoView({ block: "nearest" });
  }, [number, term, page]);

  function go(next: number) {
    if (!Number.isInteger(next) || next < 1 || next > doc.pageCount || next === number) return;
    setNumber(next);
    save(next);
  }

  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  return (
    <dialog ref={dialog} aria-labelledby="reader-title" onCancel={onClose}
      className="m-auto h-[100dvh] max-h-none w-screen max-w-none overflow-hidden bg-card text-foreground shadow-xl backdrop:bg-black/50 lg:h-[94dvh] lg:w-[95vw] lg:max-w-[1500px] lg:rounded-xl">
      <div className="flex h-full flex-col">
        <header className="flex items-center gap-2 border-b px-3 py-2 sm:px-5">
          <h2 id="reader-title" className="min-w-0 flex-1 truncate text-lg font-semibold">{doc.name}</h2>
          <Button asChild size="icon" variant="ghost">
            <a href={url} download aria-label="Descargar PDF" title="Descargar PDF"><Download /></a>
          </Button>
          <Button size="icon" variant="ghost" aria-label="Cerrar visor" onClick={onClose}><X /></Button>
        </header>
        <div className="flex flex-wrap items-center justify-between gap-x-3 border-b px-2 py-1 sm:px-5">
          <div className="flex items-center gap-2 text-sm tabular-nums">
            <Button size="compact" variant="ghost" aria-label="Página anterior" disabled={number === 1} onClick={() => go(number - 1)}><ChevronLeft /></Button>
            <form onSubmit={event => {
              event.preventDefault();
              const field = event.currentTarget.elements.namedItem("page") as HTMLInputElement;
              go(field.valueAsNumber);
            }}>
              <Input key={number} aria-label="Página" name="page" type="number" defaultValue={number}
                className="h-9 w-18" min={1} max={doc.pageCount} required onBlur={event => {
                  go(event.target.valueAsNumber);
                  if (!event.target.validity.valid) event.target.value = String(number);
                }} />
            </form>
            de {doc.pageCount}
            <Button size="compact" variant="ghost" aria-label="Página siguiente" disabled={number === doc.pageCount} onClick={() => go(number + 1)}><ChevronRight /></Button>
          </div>
          <div className="flex items-center gap-1">
            <Button size="compact" variant="ghost" aria-label="Reducir" disabled={zoom <= 50} onClick={() => setZoom(zoom - 25)}><Minus /></Button>
            <Button className="min-h-9 px-2 tabular-nums" variant="ghost" title="Ajustar al ancho" onClick={() => setZoom(100)}>{zoom}%</Button>
            <Button size="compact" variant="ghost" aria-label="Ampliar" disabled={zoom >= 250} onClick={() => setZoom(zoom + 25)}><Plus /></Button>
          </div>
          {position.data?.status === "failed" && (
            <p role="alert" className="text-sm text-destructive">
              No se guardó la página. <Button variant="ghost" onClick={() => save(number)}>Reintentar</Button>
            </p>
          )}
        </div>
        <div className="grid min-h-0 flex-1 grid-rows-[55%_45%] md:grid-cols-[minmax(0,1fr)_minmax(310px,32%)] md:grid-rows-1">
          <Page url={url} number={number} zoom={zoom} />
          <aside className="flex min-h-0 min-w-0 flex-col gap-3 p-4 sm:p-5">
            <form className="flex gap-2" onSubmit={event => {
              event.preventDefault();
              if (matches.length) go(matches.find(n => n > number) ?? matches[0]);
            }}>
              <Input type="search" maxLength={200} aria-label="Buscar en el documento" placeholder="Buscar en el documento" value={input}
                onChange={event => setInput(event.target.value)} />
              <Button size="icon" aria-label="Ir a la siguiente coincidencia" disabled={!matches.length}><Search /></Button>
            </form>
            {term && text.data && <div className="flex shrink-0 items-center gap-1 overflow-x-auto text-sm whitespace-nowrap" role="status">
              {matches.length ? "Páginas" : "Sin resultados"}
              {matches.map(n => <Button key={n} size="compact" variant={number === n ? "default" : "ghost"}
                aria-label={"Resultado en página " + n} onClick={() => go(n)}>{n}</Button>)}
            </div>}
            {text.isError && <p role="alert">No se pudo leer el texto. <Button variant="outline" onClick={() => text.refetch()}>Reintentar</Button></p>}
            {page && <>
              <h3 className="flex items-center justify-between gap-2 border-t pt-3 font-semibold">Texto extraído
                <span className="rounded-md bg-accent px-2 py-1 text-xs font-semibold text-primary">
                  {page.source === "ocr" ? "OCR" : "Texto PDF"} · Pág. {number}
                </span>
              </h3>
              <p ref={extraction} key={number} tabIndex={0} className="overflow-auto text-sm leading-6 whitespace-pre-wrap [overflow-wrap:anywhere]">
                <Highlight text={page.text || "No se detectó texto en esta página."} term={term} />
              </p>
            </>}
          </aside>
        </div>
      </div>
    </dialog>
  );
}
