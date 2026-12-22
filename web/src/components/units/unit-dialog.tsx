import { useLayoutEffect, useRef } from "react";
import { useForm } from "react-hook-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Trash2, X } from "lucide-react";
import {
  maxDescriptionLength, maxTitleLength, type UnitDto, type UnitRequest,
} from "@attainment/contracts/units";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { applyUnitChange, unitKey, unitMutation } from "@/lib/unit-cache";
import { MissingUnit, NonEmptyUnit, type UnitClient } from "@/lib/units";

export type UnitAction = { kind: "create" } | { kind: "edit" | "delete"; unit: UnitDto };

type Props = {
  action: UnitAction;
  client: UnitClient;
  categoryId: string;
  onClose: (saved: boolean) => void;
};

export function UnitDialog({ action, client, categoryId, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const queryClient = useQueryClient();
  const deleting = action.kind === "delete";
  const current = action.kind === "create" ? undefined : action.unit;
  const title = deleting ? "Eliminar unidad" : current ? "Editar unidad" : "Nueva unidad";
  const { register, handleSubmit, formState: { errors } } = useForm<UnitRequest>({
    defaultValues: { title: current?.title ?? "", description: current?.description ?? "" },
  });
  const { mutate, isPending, error } = useMutation({
    ...unitMutation(categoryId),
    mutationFn: async (details: UnitRequest) => {
      if (action.kind === "delete") {
        await client.remove(categoryId, action.unit.id);
        return { deletedId: action.unit.id };
      }
      const saved = action.kind === "edit"
        ? await client.update(categoryId, action.unit.id, details)
        : await client.create(categoryId, details);
      return { saved };
    },
    onSuccess: change => applyUnitChange(queryClient, categoryId, change),
    onError(error) {
      if (error instanceof MissingUnit) void queryClient.invalidateQueries({ queryKey: unitKey(categoryId) });
    },
  });

  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    element.querySelector<HTMLElement>(deleting ? "[data-cancel]" : "input")?.focus();
    return () => element.close();
  }, [deleting]);

  return (
    <dialog ref={dialog} aria-labelledby="unit-dialog-title"
      onCancel={event => { event.preventDefault(); if (!isPending) onClose(false); }}
      className="m-auto max-h-[92dvh] w-[min(32rem,94vw)] rounded-xl bg-card text-foreground shadow-xl backdrop:bg-black/40">
      <form className="space-y-5 p-5 sm:p-7" onSubmit={handleSubmit(values => mutate(values, { onSuccess: () => onClose(true) }))}>
        <div className="flex items-center justify-between gap-2">
          <h2 id="unit-dialog-title" className="text-xl font-semibold tracking-tight">{title}</h2>
          <Button type="button" size="compact" variant="ghost" aria-label="Cerrar"
            disabled={isPending} onClick={() => onClose(false)}><X /></Button>
        </div>
        {deleting ? (
          <p className="text-muted-foreground [overflow-wrap:anywhere]">
            Vas a eliminar <strong className="text-foreground">{current?.title}</strong> de esta categoría.
            Esta acción no se puede deshacer.
          </p>
        ) : (
          <fieldset disabled={isPending} className="min-w-0 space-y-5">
            <div>
              <label htmlFor="unit-title" className="text-sm font-semibold">Título</label>
              <Input id="unit-title" className="mt-2" maxLength={maxTitleLength} placeholder="Ej. Anatomía cardiovascular"
                aria-invalid={!!errors.title} aria-describedby={errors.title ? "title-error" : undefined}
                {...register("title", { validate: value => !!value.trim() || "Escribe un título." })} />
              {errors.title && <p role="alert" id="title-error" className="mt-2 text-sm text-destructive">{errors.title.message}</p>}
            </div>
            <div>
              <label htmlFor="unit-description" className="text-sm font-semibold">
                Descripción <span className="font-normal text-muted-foreground">(opcional)</span>
              </label>
              <textarea id="unit-description" placeholder="¿Qué vas a estudiar en esta unidad?" rows={4}
                className="mt-2 block min-h-24 w-full resize-y rounded-md border border-input bg-card p-3 placeholder:text-muted-foreground focus:border-primary sm:text-sm"
                maxLength={maxDescriptionLength} {...register("description")} />
            </div>
          </fieldset>
        )}
        {error && <p role="alert" className="text-sm text-destructive">
          {error instanceof NonEmptyUnit ? "Esta unidad contiene documentos, tarjetas o exámenes. Elimínalos antes de borrar la unidad."
            : error instanceof MissingUnit ? "La categoría o la unidad ya no existe." : "No se pudo guardar el cambio. Vuelve a intentarlo."}
        </p>}
        <div className="flex flex-wrap justify-end gap-2 border-t pt-5">
          <Button data-cancel type="button" variant="ghost" disabled={isPending} onClick={() => onClose(false)}>Cancelar</Button>
          <Button type="submit" variant={deleting ? "danger" : "default"} disabled={isPending || error instanceof MissingUnit || error instanceof NonEmptyUnit}>
            {deleting && <Trash2 />}
            {isPending ? "Procesando…" : deleting ? "Eliminar" : current ? "Guardar cambios" : "Crear unidad"}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
