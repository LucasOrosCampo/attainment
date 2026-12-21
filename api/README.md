# API HTTP

Los [hosts](../hosts/compose.ts) combinan la autenticación del perfil y la búsqueda o creación del usuario interno en `resolveCurrentUser(request)`. [createApi](createApi.ts) recibe esta función y los casos de uso de categorías. Todas las rutas incluyen `Cache-Control: private, no-store` y responden 401 si falla la identificación.

[validateJson](validateJson.ts) exige `application/json` y valida el cuerpo con Zod. Cada ruta puede especificar su mensaje de error 400 y leer los datos tipados con `c.req.valid("json")`.

| Ruta | Resultado | Errores de entrada |
| --- | --- | --- |
| `GET /api/categories` | 200 con la lista del propietario ordenada por nombre | — |
| `POST /api/categories` | 201 con la categoría creada | 400 por JSON o datos inválidos, 409 por nombre repetido del propietario, 415 si el tipo no es application/json |
| `PUT /api/categories/:id` | 200 con la categoría actualizada | 400 por datos inválidos, 404 si no existe para el propietario, 409 por duplicado, 415 si el tipo no es application/json |
| `DELETE /api/categories/:id` | 204 sin cuerpo | 404 si no existe para el propietario |

Para crear basta con `{"name":"Medicina"}`. Los valores predeterminados son `teal` y `book`. Para editar se envían los tres campos, por ejemplo `{"name":"Medicina","color":"rose","icon":"heart"}`. El nombre debe tener entre 1 y 100 caracteres tras quitar espacios exteriores. Los [contratos](../contracts/) excluyen `ownerId`. Las respuestas de error contienen un campo `error` de texto.
