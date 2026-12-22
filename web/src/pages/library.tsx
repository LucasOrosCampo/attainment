import { useLayoutEffect, useRef, useState } from "react";
import { Link, useRouteContext } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { CircleAlert, FolderOpen, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { CategoryCover } from "@/components/categories/appearance";
import { CategoryDialog, type CategoryAction } from "@/components/categories/category-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { categoryKey } from "@/lib/category-cache";
import { categoryPath, library } from "@/navigation";

function normalize(value: string) {
  return value.trim().toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
}

export default function Library() {
  const { categories: client } = useRouteContext({ from: library.path });
  const [action, setAction] = useState<CategoryAction | null>(null);
  const [filter, setFilter] = useState("");
  const create = useRef<HTMLButtonElement>(null);
  const focusCreate = useRef(false);
  const categories = useQuery({
    queryKey: categoryKey,
    queryFn: ({ signal }) => client.list(signal),
    retry: false,
  });
  const items = categories.data ?? [];
  useLayoutEffect(() => {
    if (!action && focusCreate.current) {
      create.current?.focus();
      focusCreate.current = false;
    }
  }, [action]);

  const term = normalize(filter);
  const matches = items.filter(item => normalize(item.name).includes(term));
  const newCategory = (
    <Button ref={create} onClick={() => setAction({ kind: "create" })}>
      <Plus aria-hidden="true" /> Nueva categoría
    </Button>
  );

  return (
    <section className="@container space-y-5" aria-label="Categorías">
      {categories.isPending && <Card role="status" className="py-16 text-center">Cargando categorías…</Card>}
      {categories.isError && (
        <Card role="alert" className="flex flex-col items-center gap-4 py-12 text-center">
          <CircleAlert className="text-destructive" aria-hidden="true" />
          <h2 className="text-lg font-semibold">No se pudo actualizar la biblioteca</h2>
          <p className="text-muted-foreground">Comprueba la conexión con el servidor y vuelve a intentarlo.</p>
          <Button variant="outline" disabled={categories.isFetching} onClick={() => categories.refetch()}>Reintentar</Button>
        </Card>
      )}
      {categories.data?.length === 0 && (
        <Card className="flex flex-col items-center py-16 text-center">
          <span className="mb-6 grid size-20 place-items-center rounded-3xl bg-accent text-primary">
            <FolderOpen size={40} strokeWidth={1.6} aria-hidden="true" />
          </span>
          <h2 className="font-serif text-3xl font-medium tracking-tight">Tu biblioteca está vacía</h2>
          <p className="mt-2 mb-6 max-w-sm text-muted-foreground">Crea tu primera categoría para organizar tus materiales de estudio por temas.</p>
          {newCategory}
        </Card>
      )}
      {!!items.length && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
              Categorías <span className="rounded-full bg-accent px-2.5 py-0.5 text-sm text-primary">{items.length}</span>
            </h2>
            <div className="relative order-last w-full @[680px]:order-none @[680px]:ml-auto @[680px]:w-60">
              <Search size={18} className="absolute top-3.5 left-3 text-muted-foreground" aria-hidden="true" />
              <Input type="search" className="pl-10" placeholder="Buscar categorías" aria-label="Buscar categorías"
                value={filter} onChange={event => setFilter(event.target.value)} />
            </div>
            {newCategory}
          </div>
          <ul className="grid gap-5 @[520px]:grid-cols-2 @[850px]:grid-cols-3">
            {matches.map(item => (
              <li key={item.id} className="min-w-0">
                <Card className="relative h-full overflow-hidden p-0 transition-colors hover:border-primary">
                  <CategoryCover {...item} />
                  <div className="flex items-center gap-2 py-3 pr-3 pl-5">
                    <h3 className="mr-auto min-w-0 text-lg font-semibold tracking-tight [overflow-wrap:anywhere]">
                      <Link to={categoryPath} params={{ categoryId: item.id }}
                        className="after:absolute after:inset-0 hover:text-primary">{item.name}</Link>
                    </h3>
                    <div className="relative flex">
                      <Button variant="ghost" size="icon" title="Editar" aria-label={"Editar " + item.name}
                        onClick={() => setAction({ kind: "edit", category: item })}><Pencil /></Button>
                      <Button variant="ghost" size="icon" title="Eliminar" aria-label={"Eliminar " + item.name}
                        className="hover:bg-destructive/10 hover:text-destructive"
                        onClick={() => setAction({ kind: "delete", category: item })}><Trash2 /></Button>
                    </div>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
          {!matches.length && (
            <Card className="py-10 text-center">
              <p role="status">No se encontraron categorías.</p>
              <Button className="mt-3" variant="outline" onClick={() => setFilter("")}>Limpiar búsqueda</Button>
            </Card>
          )}
        </>
      )}
      {action && <CategoryDialog client={client} action={action} onClose={saved => {
        focusCreate.current = saved;
        if (saved) setFilter("");
        setAction(null);
      }} />}
    </section>
  );
}
