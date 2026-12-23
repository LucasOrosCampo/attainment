import type { DocumentLocation } from "./document-cache.ts";

const messages: Record<string, string> = {
  selection: "Elige páginas con texto y reduce el intervalo a menos de 12 000 caracteres.",
  model: "Comprueba el modelo configurado y su instalación en el servidor.",
  output: "La IA no devolvió resultados válidos con citas verificables. Prueba con menos elementos u otras páginas.",
  provider: "No se pudo conectar con el proveedor. Comprueba el servicio y sus credenciales.",
  providerKey: "OpenAI no aceptó la clave. Sustitúyela en Ajustes y vuelve a autorizar el envío.",
  providerQuota: "OpenAI indica que falta saldo o se alcanzó el límite del proyecto. Revisa la facturación de la API.",
  providerAccess: "El proyecto de OpenAI no tiene acceso al modelo o a la API de generación. Revisa los permisos de la clave.",
  cancelled: "Se canceló la generación.",
  timeout: "Se agotó el tiempo de generación. Prueba con menos páginas.",
  busy: "El proveedor está ocupado. Vuelve a intentarlo en unos instantes.",
  consent: "Debes autorizar el envío a OpenAI.",
  deleted: "Este lote ya se guardó y se eliminaron tarjetas. Descarta la vista previa para empezar otro lote.",
  examDeleted: "Este examen ya se eliminó. Cierra el generador y ábrelo de nuevo para crear otro.",
};
export function unitUrl({ categoryId, unitId }: DocumentLocation) {
  return "/api/categories/" + encodeURIComponent(categoryId) + "/units/" + encodeURIComponent(unitId);
}

export class StudyRequestError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function request(url: string, method = "GET", data?: unknown, signal?: AbortSignal): Promise<unknown> {
  const response = await fetch(url, {
    method, signal, headers: data ? { "content-type": "application/json" } : {}, body: JSON.stringify(data),
  }).catch(error => {
    if (signal?.aborted) throw error;
    throw new Error("Comprueba tu conexión e inténtalo de nuevo.");
  });
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null);
    const code = body && typeof body === "object" && "error" in body && typeof body.error === "string" ? body.error : "";
    const message = Object.hasOwn(messages, code) ? messages[code] : (response.status === 409
      ? "El contenido ha cambiado. Actualiza la página." : "No se pudo completar la operación. Vuelve a intentarlo.");
    throw new StudyRequestError(message, response.status);
  }
  return response.status === 204 ? undefined : response.json();
}
