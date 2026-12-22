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
| `POST` | 201 con la unidad añadida al final |
| `PUT /:id` | 200 con la unidad actualizada en la misma posición |
| `DELETE /:id` | 204 sin cuerpo |
| `PUT /order` | 200 con el nuevo listado ordenado |

Para crear o editar envía, por ejemplo, `{"title":"Anatomía","description":"Estudio del corazón"}`. El título admite de 1 a 150 caracteres y la descripción hasta 2000. Si omites la descripción se guarda una cadena vacía. La respuesta incluye también el UUID de la unidad en `id`.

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
