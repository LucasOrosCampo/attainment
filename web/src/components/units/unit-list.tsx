import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, BookOpen, Pencil, Trash2 } from "lucide-react";
import type { UnitCollection } from "@attainment/contracts/units";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { applyUnitChange, unitKey } from "@/lib/unit-cache";
import { MissingUnit, OrderConflict, type UnitClient } from "@/lib/units";
import { unitPath } from "@/navigation";
import type { UnitAction } from "./unit-dialog";

type Props = UnitCollection & {
  client: UnitClient;
  onAction: (action: UnitAction) => void;
};

export function UnitList({ category, units, client, onAction }: Props) {
  const categoryId = category.id;
  const queryClient = useQueryClient();
  const [announcement, setAnnouncement] = useState("");
  const order = useMutation({
    mutationKey: unitKey(categoryId),
    mutationFn: async ({ index, offset }: { index: number; offset: number }) => {
      const ids = units.map(unit => unit.id);
      const target = index + offset;
      [ids[index], ids[target]] = [ids[target], ids[index]];
      return client.reorder(categoryId, ids);
    },
    async onSuccess(ordered, { index, offset }) {
      await applyUnitChange(queryClient, categoryId, { ordered });
      const position = index + offset;
      setAnnouncement(ordered[position].title + ", posición " + (position + 1) + " de " + ordered.length);
    },
    onError(error) {
      if (error instanceof OrderConflict || error instanceof MissingUnit) {
        void queryClient.invalidateQueries({ queryKey: unitKey(categoryId) });
      }
    },
  });

  if (!units.length) return (
    <Card className="flex flex-col items-center gap-3 py-14 text-center">
      <BookOpen size={36} strokeWidth={1.6} className="text-primary" aria-hidden="true" />
      <h3 className="text-lg font-semibold">Todavía no hay unidades</h3>
      <p className="max-w-sm text-muted-foreground">Crea una unidad para cada tema que quieras estudiar en esta categoría.</p>
    </Card>
  );

  return (
    <>
      <p className="sr-only" role="status">{order.isPending ? "Guardando orden…" : announcement}</p>
      {order.isError && <p className="mb-4 text-sm text-destructive" role="alert">
        {order.error instanceof OrderConflict ? "La lista ha cambiado. Revisa las unidades y vuelve a intentarlo."
          : "No se pudo guardar el orden. Vuelve a intentarlo."}
      </p>}
      <ol className="space-y-3" aria-label="Unidades de estudio" aria-busy={order.isPending}>
        {units.map((unit, index) => (
          <li key={unit.id}>
            <Card className="flex flex-col gap-3 p-4 @[620px]:flex-row @[620px]:items-center @[620px]:px-5">
              <Link to={unitPath} params={{ categoryId, unitId: unit.id }}
                className="group flex min-w-0 flex-1 items-center gap-4 rounded-md">
                <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-lg bg-accent text-lg font-semibold text-primary tabular-nums">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div className="min-w-0 [overflow-wrap:anywhere]">
                  <h3 className="text-lg font-semibold tracking-tight group-hover:text-primary">{unit.title}</h3>
                  {unit.description && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{unit.description}</p>}
                </div>
              </Link>
              <div className="flex items-center justify-between gap-2 border-t pt-2 @[620px]:border-0 @[620px]:pt-0">
                <div className="flex">
                  {[-1, 1].map(offset => {
                    const up = offset < 0;
                    const label = up ? "Subir" : "Bajar";
                    const disabled = order.isPending || (up ? index === 0 : index === units.length - 1);
                    return (
                      <Button key={offset} variant="ghost" size="icon" title={label} aria-label={label + " " + unit.title}
                        className="aria-disabled:cursor-default aria-disabled:opacity-35" aria-disabled={disabled}
                        onClick={() => { if (!disabled) order.mutate({ index, offset }); }}>
                        {up ? <ArrowUp /> : <ArrowDown />}
                      </Button>
                    );
                  })}
                </div>
                <div className="flex @[620px]:border-l @[620px]:pl-2">
                  <Button variant="ghost" size="icon" title="Editar" aria-label={"Editar " + unit.title}
                    disabled={order.isPending} onClick={() => onAction({ kind: "edit", unit })}><Pencil /></Button>
                  <Button variant="ghost" size="icon" title="Eliminar" aria-label={"Eliminar " + unit.title}
                    className="hover:bg-destructive/10 hover:text-destructive" disabled={order.isPending}
                    onClick={() => onAction({ kind: "delete", unit })}><Trash2 /></Button>
                </div>
              </div>
            </Card>
          </li>
        ))}
      </ol>
    </>
  );
}
