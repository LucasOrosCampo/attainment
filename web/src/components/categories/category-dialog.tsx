import { useLayoutEffect, useRef } from "react";
import { useForm } from "react-hook-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Trash2, X } from "lucide-react";
import {
  categoryColors, categoryIcons, updateCategoryRequest, type CategoryDto, type UpdateCategoryRequest,
} from "@attainment/contracts/categories";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DuplicateCategory, MissingCategory, NonEmptyCategory, type CategoryClient } from "@/lib/categories";
import { applyCategoryChange, categoryKey } from "@/lib/category-cache";
import { cn } from "@/lib/utils";
import { colors, icons } from "./appearance";

export type CategoryAction =
  | { kind: "create" }
  | { kind: "edit" | "delete"; category: CategoryDto };

type Props = {
  action: CategoryAction;
  client: CategoryClient;
  onClose: (saved: boolean) => void;
};

export function CategoryDialog({ action, client, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const queryClient = useQueryClient();
  const deleting = action.kind === "delete";
  const current = action.kind === "create" ? undefined : action.category;
  const title = deleting ? "Eliminar categoría" : current ? "Editar categoría" : "Nueva categoría";
  const { register, handleSubmit, setError, setFocus, clearErrors, watch, formState: { errors } } = useForm<UpdateCategoryRequest>({
    defaultValues: {
      name: current?.name ?? "", color: current?.color ?? "teal", icon: current?.icon ?? "book",
    },
  });
  const color = watch("color");
  const icon = watch("icon");
  const mutation = useMutation({
    mutationFn: async (details: UpdateCategoryRequest) => {
      if (action.kind === "delete") {
        await client.remove(action.category.id);
        return { deletedId: action.category.id };
      }
      const saved = action.kind === "edit"
        ? await client.update(action.category.id, details)
        : await client.create(details);
      return { saved };
    },
    async onSuccess(change) {
      await applyCategoryChange(queryClient, change);
      onClose(true);
    },
    onError(error) {
      if (error instanceof DuplicateCategory) {
        setError("name", { message: "Ya tienes una categoría con este nombre." });
      }
      if (error instanceof MissingCategory) void queryClient.invalidateQueries({ queryKey: categoryKey });
    },
  });

  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    element.querySelector<HTMLElement>(deleting ? "[data-cancel]" : "input")?.focus();
    return () => element.close();
  }, [deleting]);

  useLayoutEffect(() => {
    if (errors.name && !mutation.isPending) setFocus("name");
  }, [errors.name, mutation.isPending, setFocus]);

  const submit = handleSubmit(values => {
    const parsed = updateCategoryRequest.safeParse(values);
    if (!parsed.success) {
      setError("name", { message: "Escribe un nombre de entre 1 y 100 caracteres." });
      return;
    }
    mutation.mutate(parsed.data);
  });
  const { isPending, error } = mutation;

  return (
    <dialog ref={dialog} aria-labelledby="category-title"
      onCancel={event => { event.preventDefault(); if (!isPending) onClose(false); }}
      className="m-auto max-h-[92dvh] w-[min(30rem,94vw)] rounded-xl bg-card text-foreground shadow-xl backdrop:bg-black/40">
      <form onSubmit={submit} className="space-y-5 p-5 sm:p-7">
        <div className="flex items-center justify-between gap-2">
          <h2 id="category-title" className="text-xl font-semibold tracking-tight">{title}</h2>
          <Button type="button" size="compact" variant="ghost" aria-label="Cerrar"
            disabled={isPending} onClick={() => onClose(false)}><X /></Button>
        </div>
        {deleting ? (
          <p className="text-muted-foreground [overflow-wrap:anywhere]">
            Vas a eliminar <strong className="text-foreground">{current?.name}</strong> de la biblioteca.
            Esta acción no se puede deshacer.
          </p>
        ) : (
          <fieldset disabled={isPending} className="min-w-0 space-y-5">
            <div>
              <label htmlFor="category-name" className="text-sm font-semibold">Nombre</label>
              <Input id="category-name" placeholder="Ej. Anatomía" className="mt-2" maxLength={100}
                aria-invalid={!!errors.name} aria-describedby={errors.name ? "category-error" : undefined}
                {...register("name", { onChange: () => clearErrors("name") })} />
              {errors.name && <p id="category-error" role="alert" className="mt-2 text-sm text-destructive">{errors.name.message}</p>}
            </div>
            <fieldset>
              <legend className="mb-2 text-sm font-semibold">Color</legend>
              <div className="grid grid-cols-6 gap-1">
                {categoryColors.map(value => {
                  const [label, tone] = colors[value];
                  return (
                    <label key={value} title={label} className={cn("grid h-11 cursor-pointer place-items-center rounded-md has-focus-visible:outline-2", tone)}>
                      <input type="radio" {...register("color")} value={value} aria-label={label} className="sr-only" />
                      <span className={cn("grid size-8 place-items-center rounded-full bg-current", color === value && "ring-2 ring-current ring-offset-2 ring-offset-card")}>
                        {color === value && <Check size={18} strokeWidth={3} className="text-card" />}
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
            <fieldset>
              <legend className="mb-2 text-sm font-semibold">Icono</legend>
              <div className="grid grid-cols-4 gap-2 min-[400px]:grid-cols-6">
                {categoryIcons.map(value => {
                  const [Icon, label] = icons[value];
                  return (
                    <label key={value} title={label} className={cn(
                      "grid h-11 cursor-pointer place-items-center rounded-md border hover:bg-muted has-focus-visible:outline-2",
                      icon === value ? [colors[color][1], "border-current bg-current/10"] : "text-muted-foreground",
                    )}>
                      <input type="radio" {...register("icon")} value={value} aria-label={label} className="sr-only" />
                      <Icon aria-hidden="true" size={22} />
                    </label>
                  );
                })}
              </div>
            </fieldset>
          </fieldset>
        )}
        {error && !(error instanceof DuplicateCategory) && (
          <p role="alert" className="text-sm text-destructive">
            {error instanceof NonEmptyCategory ? "Esta categoría contiene unidades. Elimínalas antes de borrar la categoría."
              : error instanceof MissingCategory ? "La categoría ya no existe."
              : "No se pudo completar la operación. Vuelve a intentarlo."}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2 border-t pt-5">
          <Button type="button" data-cancel variant="ghost" disabled={isPending} onClick={() => onClose(false)}>Cancelar</Button>
          <Button type="submit" variant={deleting ? "danger" : "default"} disabled={isPending || error instanceof MissingCategory || error instanceof NonEmptyCategory}>
            {deleting && <Trash2 />}
            {isPending ? "Procesando…" : deleting ? "Eliminar" : current ? "Guardar cambios" : "Crear categoría"}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
