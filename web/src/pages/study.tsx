import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useParams, useRouter } from "@tanstack/react-router";
import { useIsMutating, useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, BookOpen, ChevronRight, Files, Pencil, Plus } from "lucide-react";
import type { CategoryDto } from "@attainment/contracts/categories";
import type { UnitDto } from "@attainment/contracts/units";
import { colors, CoverLines, icons } from "@/components/categories/appearance";
import { UnitDialog, type UnitAction } from "@/components/units/unit-dialog";
import { UnitList } from "@/components/units/unit-list";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { unitKey, unitLookup } from "@/lib/unit-cache";
import { MissingUnit } from "@/lib/units";
import { cn } from "@/lib/utils";
import { categoryPath, library, unitPath } from "@/navigation";

function Breadcrumbs({ category, unit }: { category?: CategoryDto; unit?: UnitDto }) {
  return (
    <nav aria-label="Ruta de navegación" className="flex min-w-0 flex-wrap items-center gap-2 text-sm font-medium lg:self-center">
      <Link to={library.path} className="flex items-center gap-2 rounded-sm text-muted-foreground hover:text-primary">
        <BookOpen size={18} aria-hidden="true" /> Biblioteca
      </Link>
      {category && <>
        <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
        {unit ? (
          <Link to={categoryPath} params={{ categoryId: category.id }}
            className="max-w-full truncate rounded-sm text-muted-foreground hover:text-primary">{category.name}</Link>
        ) : <span aria-current="page" className="max-w-full truncate">{category.name}</span>}
      </>}
      {unit && <>
        <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
        <span aria-current="page" className="max-w-full truncate">{unit.title}</span>
      </>}
    </nav>
  );
}

function Cover({ category, unit, number }: { category: CategoryDto; unit?: UnitDto; number: number }) {
  const [Icon] = icons[category.icon];
  return (
    <div className={cn("relative flex items-center gap-4 overflow-hidden rounded-xl bg-current/10 p-5 sm:gap-6 sm:p-8", colors[category.color][1])}>
      <div className="absolute inset-y-0 right-0 hidden w-2/5 @[600px]:block"><CoverLines /></div>
      <span className="grid size-14 shrink-0 place-items-center rounded-xl bg-card shadow-sm sm:size-18">
        <Icon className="size-7 sm:size-9" strokeWidth={1.7} aria-hidden="true" />
      </span>
      <div className="relative min-w-0 @[600px]:max-w-[65%]">
        <p className="text-xs font-bold tracking-widest uppercase">{unit ? "Unidad " + number : "Categoría"}</p>
        <h1 className="mt-2 font-serif text-3xl leading-tight font-medium tracking-tight text-foreground [overflow-wrap:anywhere] sm:text-4xl">
          {unit?.title ?? category.name}
        </h1>
      </div>
    </div>
  );
}

function Materials() {
  return (
    <Card className="flex flex-col items-center gap-3 py-12 text-center">
      <span className="grid size-14 place-items-center rounded-xl bg-accent text-primary">
        <Files size={28} aria-hidden="true" />
      </span>
      <h3 className="text-lg font-semibold">Sin documentos</h3>
      <p className="max-w-sm text-muted-foreground">Próximamente podrás añadir y consultar los PDF de esta unidad.</p>
    </Card>
  );
}

export default function Study() {
  const { categoryId, unitId } = useParams({ strict: false });
  return <StudyPage key={unitId ?? categoryId} categoryId={categoryId!} unitId={unitId} />;
}

function StudyPage({ categoryId, unitId }: { categoryId: string; unitId?: string }) {
  const client = useRouter().options.context.units;
  const [action, setAction] = useState<UnitAction | null>(null);
  const primary = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  const query = useQuery({
    queryKey: unitKey(categoryId),
    queryFn: ({ signal }) => client.list(categoryId, signal),
    retry: false,
  });
  const writing = useIsMutating({ mutationKey: unitKey(categoryId) }) > 0;
  // A modal already makes its opener inert. Keep it focusable when the modal closes.
  const busy = writing && !action;
  const category = query.data?.category;
  const units = query.data?.units ?? [];
  const { unit, index, state } = unitLookup(query, unitId);
  const categoryMissing = query.error instanceof MissingUnit && query.fetchStatus === "idle";
  const missing = categoryMissing || state === "missing";
  const title = missing ? "Página no encontrada" : unit?.title ?? category?.name ?? "Biblioteca";

  useEffect(() => {
    document.title = title + " · Attainment";
  }, [title]);
  useLayoutEffect(() => {
    if (!action && !busy && restoreFocus.current) {
      primary.current?.focus();
      restoreFocus.current = false;
    }
  }, [action, busy]);

  return (
    <>
      <Breadcrumbs category={categoryMissing ? undefined : category} unit={unit} />
      <div className="@container min-w-0 space-y-6 pt-6 lg:col-span-full lg:pt-8">
        {missing ? (
          <Card className="space-y-5 py-14 text-center">
            <h1 className="text-2xl font-semibold">Página no encontrada</h1>
            {category && !categoryMissing
              ? <Link className="text-primary underline" to={categoryPath} params={{ categoryId }}>Volver a la categoría</Link>
              : <Link className="text-primary underline" to={library.path}>Volver a la biblioteca</Link>}
          </Card>
        ) : (
          <>
            {state === "loading" && <Card role="status">Cargando unidades…</Card>}
            {state === "error" && <Card role="alert" className="flex flex-wrap items-center justify-between gap-3">
              <p>No se pudieron actualizar las unidades.</p>
              <Button variant="outline" disabled={query.isFetching} onClick={() => query.refetch()}>Reintentar</Button>
            </Card>}
            {category && (!unitId || unit) && state !== "loading" && <>
              <Cover category={category} unit={unit} number={index + 1} />
              {unit ? (
                <>
                  <section>
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                      <h2 className="text-xl font-semibold tracking-tight">Descripción</h2>
                      <Button ref={primary} disabled={busy} variant="outline" onClick={() => setAction({ kind: "edit", unit })}>
                        <Pencil /> Editar unidad
                      </Button>
                    </div>
                    <p className="max-w-prose leading-relaxed whitespace-pre-wrap text-muted-foreground [overflow-wrap:anywhere]">
                      {unit.description || "Esta unidad aún no tiene descripción."}
                    </p>
                  </section>
                  <section>
                    <h2 className="mb-4 text-xl font-semibold tracking-tight">Documentos</h2>
                    <Materials />
                  </section>
                  <nav className="flex flex-wrap gap-3" aria-label="Recorrer unidades">
                    {[-1, 1].map(offset => {
                      const adjacent = units[index + offset];
                      if (!adjacent) return null;
                      return (
                        <Button key={offset} asChild variant="outline" className={offset > 0 ? "ml-auto" : ""}>
                          <Link to={unitPath} params={{ categoryId, unitId: adjacent.id }} title={adjacent.title}>
                            {offset < 0 ? <><ArrowLeft /> Unidad anterior</> : <>Siguiente unidad <ArrowRight /></>}
                          </Link>
                        </Button>
                      );
                    })}
                  </nav>
                </>
              ) : (
                <section>
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <h2 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
                      Unidades de estudio <span className="rounded-full bg-accent px-2.5 py-0.5 text-sm text-primary">{units.length}</span>
                    </h2>
                    <Button ref={primary} disabled={busy} onClick={() => setAction({ kind: "create" })}>
                      <Plus /> Nueva unidad
                    </Button>
                  </div>
                  <UnitList busy={busy} category={category} units={units} client={client} onAction={setAction} />
                </section>
              )}
              {action && <UnitDialog action={action} client={client} categoryId={categoryId} onClose={saved => {
                restoreFocus.current = saved && action.kind !== "edit";
                setAction(null);
              }} />}
            </>}
          </>
        )}
      </div>
    </>
  );
}
