import { useLayoutEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Trash2, X } from "lucide-react";
import {
  maxDescriptionLength, maxTitleLength, type UnitDto, type UnitRequest,
} from "@attainment/contracts/units";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { applyUnitChange, unitKey, unitMutation } from "@/lib/unit-cache";
import { forgetUnitCreation, pendingUnitCreation, rememberUnitCreation } from "@/lib/unit-creation";
import { DeletedUnitCreation, MissingUnit, NonEmptyUnit, UnitCreationConflict, UnitEditConflict, type UnitClient } from "@/lib/units";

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
  const [baseline, setBaseline] = useState(current);
  const [creation, setCreation] = useState(() => action.kind === "create" ? pendingUnitCreation(categoryId) : undefined);
  const title = deleting ? "Eliminar unidad" : current ? "Editar unidad" : "Nueva unidad";
  const { register, handleSubmit, getValues, reset, formState: { errors } } = useForm<UnitRequest>({
    defaultValues: { title: current?.title ?? creation?.details.title ?? "", description: current?.description ?? creation?.details.description ?? "" },
  });
  const { mutate, isPending, error, reset: resetMutation } = useMutation({
    ...unitMutation(categoryId),
    mutationFn: async ({ details, key }: { details: UnitRequest; key?: string }) => {
      if (action.kind === "delete") {
        await client.remove(categoryId, action.unit.id);
        return { deletedId: action.unit.id };
      }
      if (action.kind === "edit") {
        return { saved: await client.update(categoryId, action.unit.id, details, baseline!.revision) };
      }
      return { saved: await client.create(categoryId, details, key!) };
    },
    onSuccess: change => applyUnitChange(queryClient, categoryId, change),
    onError(error, { key }) {
      if (error instanceof UnitEditConflict) void applyUnitChange(queryClient, categoryId, { saved: error.current });
      else if (key || error instanceof MissingUnit) {
        void queryClient.invalidateQueries({ queryKey: unitKey(categoryId) });
      }
    },
    onSettled(_result, error, { key }) {
      if (key && (!error || error instanceof MissingUnit || error instanceof UnitCreationConflict || error instanceof DeletedUnitCreation)) {
        forgetUnitCreation(categoryId, key);
      }
    },
  });
  const conflict = error instanceof UnitEditConflict ? error.current : undefined;
  const blocked = error instanceof MissingUnit || error instanceof NonEmptyUnit ||
    error instanceof UnitCreationConflict || error instanceof DeletedUnitCreation;
  const retryCreation = !!creation && !blocked;
  const closeAfterSaving = { onSuccess: () => onClose(true) };

  function save(details: UnitRequest) {
    if (action.kind !== "create") {
      mutate({ details }, closeAfterSaving);
      return;
    }
    const pending = pendingUnitCreation(categoryId);
    if (pending) {
      setCreation(pending);
      reset(pending.details);
      return;
    }
    const snapshot = rememberUnitCreation(categoryId, details);
    setCreation(snapshot);
    mutate(snapshot, closeAfterSaving);
  }

  function reviewCurrentVersion(latest: UnitDto) {
    const values = getValues();
    reset({
      title: values.title.trim() === baseline!.title ? latest.title : values.title,
      description: values.description.trim() === baseline!.description ? latest.description : values.description,
    });
    setBaseline(latest);
    resetMutation();
  }

  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    const input = deleting ? "[data-cancel]" : "input:not(:disabled)";
    (element.querySelector<HTMLElement>(input) ?? element.querySelector<HTMLElement>("[data-submit]"))?.focus();
    return () => element.close();
  }, [deleting]);

  return (
    <dialog ref={dialog} aria-labelledby="unit-dialog-title"
      onCancel={event => { event.preventDefault(); if (!isPending) onClose(false); }}
      className="m-auto max-h-[92dvh] w-[min(32rem,94vw)] rounded-xl bg-card text-foreground shadow-xl backdrop:bg-black/40">
      <form className="space-y-5 p-5 sm:p-7" onSubmit={event => {
        event.preventDefault();
        if (isPending || blocked || conflict) return;
        if (creation) mutate(creation, closeAfterSaving);
        else void handleSubmit(save)(event);
      }}>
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
          <fieldset disabled={isPending || retryCreation} className="min-w-0 space-y-5">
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
        {conflict && <div className="space-y-2 rounded-md border p-3 text-sm [overflow-wrap:anywhere]">
          <p role="alert">La unidad cambió mientras la editabas. Revisa la versión guardada antes de volver a guardar.</p>
          <p><strong>Título guardado</strong> · {conflict.title}</p>
          <p className="whitespace-pre-wrap"><strong>Descripción guardada</strong> · {conflict.description || "Sin descripción"}</p>
          <Button type="button" variant="outline" onClick={() => reviewCurrentVersion(conflict)}>
            Combinar con mis cambios
          </Button>
        </div>}
        {error && !conflict && <p role="alert" className="text-sm text-destructive">
          {error instanceof NonEmptyUnit ? "Esta unidad contiene documentos, tarjetas o exámenes. Elimínalos antes de borrar la unidad."
            : error instanceof MissingUnit ? "La categoría o la unidad ya no existe."
            : error instanceof UnitCreationConflict ? "Esta solicitud de creación ya se usó. Revisa la lista de unidades."
            : error instanceof DeletedUnitCreation ? "La unidad de esta solicitud ya se eliminó."
            : retryCreation ? "No se pudo confirmar la creación. Puedes reintentar con los mismos datos."
            : "No se pudo guardar el cambio. Vuelve a intentarlo."}
        </p>}
        {retryCreation && !isPending && !error && <p role="status" className="text-sm text-muted-foreground">
          Hay una creación pendiente. Puedes recuperar la unidad reintentando con los mismos datos.
        </p>}
        <div className="flex flex-wrap justify-end gap-2 border-t pt-5">
          <Button data-cancel type="button" variant="ghost" disabled={isPending} onClick={() => onClose(false)}>Cancelar</Button>
          <Button data-submit type="submit" variant={deleting ? "danger" : "default"} disabled={isPending || blocked || !!conflict}>
            {deleting && <Trash2 />}
            {isPending ? "Procesando…" : deleting ? "Eliminar" : current ? "Guardar cambios" : retryCreation ? "Reintentar creación" : "Crear unidad"}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
