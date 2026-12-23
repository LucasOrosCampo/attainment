import { lazy, Suspense, useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { useIsMutating, useQuery } from "@tanstack/react-query";
import { Download, FileText, LoaderCircle, Pencil, Trash2, Upload, X } from "lucide-react";
import { documentName, maxPages, type DocumentDto } from "@attainment/contracts/documents";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { documentKey, type DocumentLocation } from "@/lib/document-cache";
import { DeletedDocumentImport, useDocumentWrite, type ImportRequest } from "@/lib/documents";
import { cn } from "@/lib/utils";

const Reader = lazy(() => import("./reader"));
type Action = { kind: "read" | "rename" | "delete"; doc: DocumentDto };

function size(bytes: number) {
  return bytes < 1048576 ? Math.ceil(bytes / 1024) + " KB" : (bytes / 1048576).toFixed(1) + " MB";
}

export function Documents(location: DocumentLocation) {
  const client = useRouter().options.context.documents;
  const key = documentKey(location);
  const query = useQuery({ queryKey: key, queryFn: ({ signal }) => client.list(location, signal), retry: false });
  const write = useDocumentWrite(client, location);
  const busy = useIsMutating({ mutationKey: key }) > 0;
  const picker = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const [action, setAction] = useState<Action>();
  const [drag, setDrag] = useState(false);
  const [force, setForce] = useState(false);
  const [progress, setProgress] = useState("");
  const importing = useRef(false);
  const [errors, setErrors] = useState<{ request: ImportRequest; message: string; retry: boolean }[]>([]);

  async function upload(requests: ImportRequest[]) {
    if (busy || importing.current || !requests.length) return;
    importing.current = true;
    setErrors(previous => previous.filter(error => !requests.some(request => request.key === error.request.key)));
    try {
      for (const [index, request] of requests.entries()) {
        setProgress(`Procesando ${index + 1} de ${requests.length} · ${request.file.name}`);
        try {
          await write.mutateAsync(request);
        } catch (error) {
          const message = error instanceof Error ? error.message : "Error al importar.";
          setErrors(previous => [...previous, { request, message, retry: !(error instanceof DeletedDocumentImport) }]);
        }
      }
    } finally {
      importing.current = false;
      setProgress("");
    }
  }

  function add(files: File[]) {
    void upload(files.map(file => ({ file, force, key: crypto.randomUUID() })));
  }

  return (
    <section aria-labelledby="documents-title" className="space-y-4">
      <h2 id="documents-title" className="flex items-center gap-2 text-xl font-semibold tracking-tight">
        Documentos
        {query.data && <span className="rounded-full bg-accent px-2.5 py-0.5 text-sm text-primary">{query.data.length}</span>}
      </h2>
      {query.isPending && <p role="status">Cargando documentos…</p>}
      {query.isError && <p role="alert" className="flex flex-wrap items-center gap-3 text-destructive">
        {query.error.message}
        <Button variant="outline" onClick={() => query.refetch()}>Reintentar</Button>
      </p>}
      {query.data && <>
        <div className={cn("flex flex-wrap items-center gap-4 rounded-lg border border-dashed border-input bg-card p-5",
          drag && "border-primary bg-accent")}
          onDragOver={event => { event.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={event => {
            event.preventDefault();
            setDrag(false);
            add(Array.from(event.dataTransfer.files));
          }}>
          <span className="grid size-12 place-items-center rounded-lg bg-accent text-primary" aria-hidden="true">
            {busy ? <LoaderCircle className="animate-spin" /> : <Upload />}
          </span>
          <div className="min-w-0 flex-[1_1_260px]">
            <p className="font-semibold [overflow-wrap:anywhere]" role="status">
              {progress || (busy ? "Guardando cambios…" : "Arrastra aquí tus PDF")}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">Hasta 50 MB y {maxPages} páginas por archivo. OCR automático en español e inglés.</p>
            <label className="mt-2 flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-primary" disabled={busy}
                checked={force} onChange={event => setForce(event.target.checked)} />
              Aplicar OCR a todas las páginas
            </label>
          </div>
          <input hidden type="file" accept=".pdf,application/pdf" multiple ref={picker}
            onChange={event => { add(Array.from(event.target.files ?? [])); event.target.value = ""; }} />
          <Button ref={opener} aria-disabled={busy} onClick={() => { if (!busy) picker.current?.click(); }}>
            <Upload /> Añadir PDF
          </Button>
        </div>
        {errors.length > 0 && <div role="alert" className="text-sm text-destructive [overflow-wrap:anywhere]">
          {errors.map(({ request, message, retry }) => (
            <div key={request.key} className="flex flex-wrap items-center gap-2">
              <p>{request.file.name} · {message}</p>
              {retry && <Button variant="outline" type="button" disabled={busy}
                onClick={() => { void upload([request]); }}>Reintentar importación</Button>}
            </div>
          ))}
        </div>}
        <ul className="space-y-3">
          {query.data.map(doc => (
            <li key={doc.id}>
              <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
                <button className="group flex min-w-0 flex-[1_1_250px] items-center gap-4 rounded-md text-left"
                  disabled={doc.deletionPending} onClick={() => setAction({ kind: "read", doc })} aria-label={"Abrir " + doc.name}>
                  <span className="grid size-12 shrink-0 place-items-center rounded-lg bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200">
                    <FileText aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-semibold group-hover:text-primary [overflow-wrap:anywhere]">{doc.name}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                      PDF · {size(doc.bytes)} · Pág. {doc.lastPage} de {doc.pageCount}
                      {doc.deletionPending && <span className="text-destructive">Eliminación pendiente</span>}
                      {doc.ocrPages > 0 && <span className="rounded-md bg-accent px-2 py-0.5 text-xs font-semibold text-primary">
                        OCR · {doc.ocrPages} {doc.ocrPages === 1 ? "página" : "páginas"}
                      </span>}
                    </span>
                  </span>
                </button>
                <div className="ml-auto flex">
                  {!doc.deletionPending && <Button asChild size="icon" variant="ghost">
                    <a href={client.file(location, doc.id)} download title="Descargar" aria-label={"Descargar " + doc.name}><Download /></a>
                  </Button>}
                  <Button size="icon" variant="ghost" title="Renombrar" disabled={busy || doc.deletionPending} aria-label={"Renombrar " + doc.name}
                    onClick={() => setAction({ kind: "rename", doc })}><Pencil /></Button>
                  <Button size="icon" variant="ghost" title="Eliminar" disabled={busy} aria-label={"Eliminar " + doc.name}
                    className="hover:text-destructive" onClick={() => setAction({ kind: "delete", doc })}><Trash2 /></Button>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      </>}
      {action && (action.kind === "read" ? (
        <Suspense fallback={<p role="status">Abriendo PDF…</p>}>
          <Reader doc={action.doc} location={location} onClose={() => setAction(undefined)} />
        </Suspense>
      ) : (
        <EditDialog location={location} action={action} onClose={removed => {
          setAction(undefined);
          if (removed) requestAnimationFrame(() => opener.current?.focus());
        }} />
      ))}
    </section>
  );
}

function EditDialog({ location, action, onClose }: {
  location: DocumentLocation; action: Action; onClose: (removed: boolean) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { doc, kind } = action;
  const deleting = kind === "delete";
  const [name, setName] = useState(doc.name);
  const parsed = documentName.safeParse(name);
  const write = useDocumentWrite(useRouter().options.context.documents, location);
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    element.querySelector<HTMLElement>(deleting ? "[data-cancel]" : "input")?.focus();
    return () => element.close();
  }, [deleting]);
  return (
    <dialog ref={dialog} aria-labelledby="pdf-dialog-title"
      className="m-auto w-[min(94vw,30rem)] rounded-xl bg-card p-6 text-foreground shadow-xl backdrop:bg-black/40"
      onCancel={event => { event.preventDefault(); if (!write.isPending) onClose(false); }}>
      <form className="space-y-5" onSubmit={event => {
        event.preventDefault();
        if (write.isPending || !parsed.success) return;
        write.mutate(deleting ? { id: doc.id } : { id: doc.id, change: { name: parsed.data } },
          { onSuccess: () => onClose(deleting) });
      }}>
        <div className="flex items-center justify-between">
          <h2 id="pdf-dialog-title" className="text-xl font-semibold">{deleting ? "Eliminar PDF" : "Renombrar PDF"}</h2>
          <Button type="button" variant="ghost" size="compact" aria-label="Cerrar" disabled={write.isPending} onClick={() => onClose(false)}><X /></Button>
        </div>
        {deleting ? <p className="[overflow-wrap:anywhere]">Se eliminarán «{doc.name}» y su texto extraído. Esta acción no se puede deshacer.</p> :
          <label className="block">Nombre
            <Input className="mt-2" value={name} onChange={e => setName(e.target.value)}
              maxLength={180} disabled={write.isPending} aria-invalid={!parsed.success} />
            {!parsed.success && <span role="alert" className="text-sm text-destructive">Escribe un nombre válido sin barras.</span>}
          </label>}
        {write.error && <p role="alert">{write.error.message}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button data-cancel type="button" variant="ghost" disabled={write.isPending} onClick={() => onClose(false)}>Cancelar</Button>
          <Button type="submit" variant={deleting ? "danger" : "default"} disabled={write.isPending || !parsed.success}>
            {deleting ? "Eliminar" : "Guardar cambios"}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
