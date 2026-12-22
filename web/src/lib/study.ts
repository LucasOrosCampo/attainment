import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { DocumentLocation } from "./document-cache";

const messages: Record<string, string> = {
  selection: "Elige páginas con texto y reduce el intervalo a menos de 12 000 caracteres.",
  model: "Comprueba el modelo configurado y su instalación en el servidor.",
  output: "La IA no devolvió resultados válidos con citas verificables. Prueba con menos elementos u otras páginas.",
  provider: "No se pudo conectar con el proveedor. Comprueba el servicio y sus credenciales.",
  timeout: "Se agotó el tiempo de generación. Prueba con menos páginas.",
  busy: "El proveedor está ocupado. Vuelve a intentarlo en unos instantes.",
  consent: "Debes autorizar el envío a OpenAI.",
};
export function unitUrl({ categoryId, unitId }: DocumentLocation) {
  return "/api/categories/" + encodeURIComponent(categoryId) + "/units/" + encodeURIComponent(unitId);
}

export async function request(url: string, method = "GET", data?: unknown, signal?: AbortSignal): Promise<unknown> {
  const response = await fetch(url, {
    method, signal, headers: data ? { "content-type": "application/json" } : {}, body: JSON.stringify(data),
  }).catch(() => { throw new Error("Comprueba tu conexión e inténtalo de nuevo."); });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(messages[body?.error] ?? (response.status === 409
      ? "El contenido ha cambiado. Actualiza la página." : "No se pudo completar la operación. Vuelve a intentarlo."));
  }
  return response.status === 204 ? undefined : response.json();
}

export function useStudyWrite<T extends { id: string }>(url: string, parse: (data: unknown) => T[]) {
  const cache = useQueryClient();
  return useMutation({
    scope: { id: url },
    mutationKey: [url],
    mutationFn: async (action: { remove: string } | { data: unknown; path?: string }) => {
      if ("remove" in action) {
        await request(url + "/" + action.remove, "DELETE");
        return action.remove;
      }
      return parse(await request(url + (action.path ?? ""), "POST", action.data));
    },
    async onSuccess(result) {
      await cache.cancelQueries({ queryKey: [url] });
      cache.setQueryData<T[]>([url], previous => {
        if (!previous) return;
        const map = new Map(previous.map(item => [item.id, item]));
        if (typeof result === "string") map.delete(result);
        else for (const row of result) map.set(row.id, row);
        return [...map.values()];
      });
    },
    onSettled() {
      void cache.invalidateQueries({ queryKey: [url] });
      void cache.invalidateQueries({ queryKey: ["practice"] });
    },
  });
}
