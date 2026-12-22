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

Para reordenar envía `{"ids":["842ac410-d2c9-4294-b75b-2eeaecaa3269"]}` con todos los UUID de la categoría en el orden deseado. Una lista vacía, repetida o con identificadores mal formados produce 400. Si el conjunto de unidades ha cambiado o contiene un UUID ajeno, la API responde 409 y conserva el orden anterior. Vuelve a consultar la lista antes de reintentar.
