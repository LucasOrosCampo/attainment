import {
  documentDto, maxBytes, pageTexts, readingPosition, type DocumentDto, type PageText, type ReadingPosition,
} from "@attainment/contracts/documents";
import { applyDocumentChange, documentKey, type DocumentLocation } from "./document-cache";
import { forgetReadingPosition, type ReadingWrite } from "./reading-position";
import { useMutation, useQueryClient } from "@tanstack/react-query";

export interface DocumentClient {
  list(location: DocumentLocation, signal: AbortSignal): Promise<DocumentDto[]>;
  upload(location: DocumentLocation, file: File, force: boolean, key: string): Promise<DocumentDto>;
  update(location: DocumentLocation, id: string, change: { name: string }): Promise<void>;
  writeReadingPosition(location: DocumentLocation, id: string, position: ReadingPosition): Promise<ReadingWrite>;
  remove(location: DocumentLocation, id: string): Promise<void>;
  text(location: DocumentLocation, id: string, signal: AbortSignal): Promise<PageText[]>;
  file(location: DocumentLocation, id: string): string;
}

const errors: Record<string, string> = {
  invalid: "El archivo no es un PDF válido.",
  encrypted: "El PDF está protegido. Importa una copia sin contraseña.",
  name: "El nombre del documento no es válido.",
  limit: "El documento supera el límite de tamaño, páginas o texto.",
  failed: "No se pudo extraer el texto del PDF.",
  deletionPending: "El disco rechazó el borrado. El host volverá a intentarlo y también puedes reintentarlo aquí.",
  importPending: "Este intento se está procesando o está pendiente de limpieza. Vuelve a intentarlo en unos instantes.",
  keyConflict: "Esta clave ya corresponde a otra importación.",
  busy: "Hay otras importaciones en curso. Inténtalo más tarde.",
};

export class DeletedDocumentImport extends Error {
  constructor() {
    super("El PDF de esta importación ya se eliminó.");
  }
}

function path({ categoryId, unitId }: DocumentLocation) {
  return `/api/categories/${encodeURIComponent(categoryId)}/units/${encodeURIComponent(unitId)}/documents`;
}

async function request(url: string, options: RequestInit, acceptConflict = false) {
  const response = await fetch(url, options);
  if (acceptConflict && response.status === 409) return response;
  if (response.status === 501) throw new Error("Este host no tiene almacenamiento PDF configurado.");
  if (response.status === 404) throw new Error("La unidad o el documento ya no existe.");
  if (response.status === 410 && options.method === "POST") throw new DeletedDocumentImport();
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(errors[body?.error] ?? "No se pudo completar la operación.");
  }
  return response;
}

function patch(change: { name: string } | ReadingPosition) {
  return { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(change) };
}

export const httpDocuments: DocumentClient = {
  async list(location, signal) {
    const response = await request(path(location), { signal });
    return documentDto.array().parse(await response.json());
  },
  async upload(location, file, force, key) {
    if (file.size > maxBytes) throw new Error(errors.limit);
    if (!/\.pdf$/i.test(file.name)) throw new Error(errors.invalid);
    const name = file.name.slice(0, -4).trim().slice(0, 180) || "Documento";
    const query = new URLSearchParams({ name, ocr: force ? "all" : "auto" });
    const response = await request(path(location) + "?" + query, {
      method: "POST", headers: { "Content-Type": "application/pdf", "Idempotency-Key": key }, body: file,
    });
    return documentDto.parse(await response.json());
  },
  async update(location, id, change) {
    await request(path(location) + "/" + id, patch(change));
  },
  async writeReadingPosition(location, id, position) {
    const response = await request(path(location) + "/" + id, patch(position), true);
    if (response.status === 409) return { position: readingPosition.parse(await response.json()), conflict: true };
    return { position: { ...position, readingRevision: position.readingRevision + 1 }, conflict: false };
  },
  async remove(location, id) {
    await request(path(location) + "/" + id, { method: "DELETE" });
  },
  async text(location, id, signal) {
    const response = await request(path(location) + "/" + id + "/text", { signal });
    return pageTexts.parse(await response.json());
  },
  file: (location, id) => path(location) + "/" + id + "/file",
};

export type ImportRequest = { file: File; force: boolean; key: string };
type Write = ImportRequest | { id: string; change: { name: string } } | { id: string };

export function useDocumentWrite(client: DocumentClient, location: DocumentLocation) {
  const cache = useQueryClient();
  const key = documentKey(location);
  return useMutation({
    scope: { id: "documents:" + location.unitId },
    mutationKey: key,
    gcTime: 0,
    mutationFn: async (action: Write) => {
      if ("file" in action) return client.upload(location, action.file, action.force, action.key);
      if ("change" in action) return client.update(location, action.id, action.change);
      return client.remove(location, action.id);
    },
    onSuccess: (created, action) => {
      if (created) return applyDocumentChange(cache, location, { created });
      if ("id" in action) {
        if (!("change" in action)) forgetReadingPosition(action.id);
        return applyDocumentChange(cache, location, action);
      }
    },
    onError: () => { void cache.invalidateQueries({ queryKey: key, exact: true }); },
  });
}
