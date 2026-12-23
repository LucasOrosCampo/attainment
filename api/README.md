# API HTTP

Los [hosts](../hosts/compose.ts) combinan la autenticación del perfil y la búsqueda o creación del usuario interno en `resolveCurrentUser(request)`. [createApi](createApi.ts) recibe esta función y los casos de uso de categorías y unidades. Todas las rutas incluyen `Cache-Control: private, no-store` y responden 401 si falla la identificación.

[validateJson](validateJson.ts) exige `application/json` y valida el cuerpo con Zod. Cada ruta puede especificar su mensaje de error 400 y leer los datos tipados con `c.req.valid("json")`.

| Ruta | Resultado | Errores de entrada |
| --- | --- | --- |
| `GET /api/categories` | 200 con la lista del propietario ordenada por nombre | — |
| `POST /api/categories` | 201 con la categoría creada | 400 por JSON o datos inválidos, 409 por nombre repetido del propietario, 415 si el tipo no es application/json |
| `PUT /api/categories/:id` | 200 con la categoría actualizada | 400 por datos inválidos, 404 si no existe para el propietario, 409 por duplicado, 415 si el tipo no es application/json |
| `DELETE /api/categories/:id` | 204 sin cuerpo | 404 si no existe para el propietario, 409 si contiene unidades |

Para crear basta con `{"name":"Medicina"}`. Los valores predeterminados son `teal` y `book`. Para editar se envían los tres campos, por ejemplo `{"name":"Medicina","color":"rose","icon":"heart"}`. El nombre debe tener entre 1 y 100 caracteres tras quitar espacios exteriores. Los [contratos](../contracts/) excluyen `ownerId`. Las respuestas de error contienen un campo `error` de texto.

## Unidades de estudio

Las [rutas de unidades](units.ts) comparten el prefijo `/api/categories/:categoryId/units`. Si la categoría o la unidad solicitada no pertenece al usuario y a la ruta indicada, la API responde 404. Las escrituras con cuerpo requieren JSON.

| Método y sufijo | Resultado |
| --- | --- |
| `GET` | 200 con `{ category, units }` en orden de estudio |
| `POST` | 201 con la unidad añadida al final, 200 al repetir una creación ya confirmada |
| `PUT /:id` | 200 con la unidad actualizada en la misma posición, 409 con `current` si la revisión es obsoleta |
| `DELETE /:id` | 204 sin cuerpo o 409 si la unidad contiene documentos |
| `PUT /order` | 200 con el nuevo listado ordenado |

Para crear envía, por ejemplo, `{"title":"Anatomía","description":"Estudio del corazón"}`. El título admite de 1 a 150 caracteres y la descripción hasta 2000. Si omites la descripción se guarda una cadena vacía. La respuesta incluye el UUID de la unidad en `id` y la revisión numérica en `revision`.

Para reintentar una creación tras perder la respuesta, envía el mismo UUID en `Idempotency-Key` y el mismo cuerpo. Una repetición válida devuelve la unidad actual. Reutilizar la clave con otros datos devuelve 409. Si la unidad ya se eliminó, devuelve 410.

Para editar envía también la `revision` de la unidad que abriste en el editor. Cada edición aceptada aumenta esa revisión.

### Reordenar sin perder cambios

`PUT /order` exige dos listas. Envía en `expectedIds` los UUID en el orden que recibiste al consultar la categoría y en `ids` esos mismos UUID en el orden deseado. Por ejemplo, para intercambiar dos unidades puedes construir el cuerpo a partir del último listado.

```js
const expectedIds = units.map(unit => unit.id);
const ids = [...expectedIds];
[ids[0], ids[1]] = [ids[1], ids[0]];
const body = JSON.stringify({ expectedIds, ids });
```

- **400** si falta una lista, está vacía, hay UUID inválidos o repetidos, o las dos listas contienen conjuntos diferentes.
- **409** si el orden o la composición actual difieren de `expectedIds`. La escritura se rechaza por completo. Vuelve a consultar la lista y revisa el cambio antes de reintentar.

La secuencia de identificadores sirve de revisión para el control de concurrencia optimista. Cambiar títulos o descripciones mantiene válida la revisión. Si la lista vuelve a tener exactamente los mismos identificadores en el mismo orden, la revisión también vuelve a ser válida.

## Documentos PDF

Las [rutas de documentos](documents.ts) usan el prefijo `/api/categories/:categoryId/units/:unitId/documents`. Todas verifican el propietario y la pertenencia a categoría y unidad. Un recurso inexistente o ajeno devuelve 404. Sin adaptador de almacenamiento el host devuelve 501.

| Método y sufijo | Resultado |
| --- | --- |
| `GET` | 200 con metadatos de los documentos de la unidad |
| `POST ?name=Apuntes&ocr=auto` | Envía los bytes originales con `Content-Type: application/pdf`. Devuelve 201 con los metadatos tras extraer el texto. Usa `ocr=all` para reconocer todas las páginas. |
| `GET /:id/file` | 200 con el original descargable |
| `GET /:id/text` | 200 con una lista ordenada de páginas, cada una con `source` (`pdf` u `ocr`) y `text` |
| `PATCH /:id` | 204 al enviar `{"name":"Anatomía"}` o `{"lastPage":2,"readingRevision":0}`. Una revisión de lectura obsoleta devuelve 409 con `lastPage` y `readingRevision` actuales. |
| `DELETE /:id` | 204 tras eliminar el documento. Si el disco impide borrarlo, devuelve 503 y la lista muestra `deletionPending: true`. |

La API acepta un PDF por petición. Los nombres admiten de 1 a 180 caracteres sin barras ni caracteres de control. Una entrada incorrecta devuelve 400, un exceso de tamaño devuelve 413 y un tipo de archivo incorrecto devuelve 415. Un PDF dañado o protegido por contraseña, o un error de extracción, devuelve 422. Si el host está ocupado, devuelve 503.


Para reintentar un `POST` tras un error de red, envía el mismo encabezado `Idempotency-Key` y los mismos bytes, nombre y modo de OCR. La clave admite hasta 128 caracteres ASCII alfanuméricos, guion o guion bajo. Si el PDF ya está guardado en esa unidad, el reintento devuelve 200 con el mismo identificador. Si la importación sigue en curso o se está limpiando, devuelve 409 con `importPending`. Si el PDF ya se eliminó o se está borrando, devuelve 410 con `importDeleted`. Usar la misma clave para otra entrada devuelve 409 con `keyConflict`.
