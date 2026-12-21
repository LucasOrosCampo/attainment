# API HTTP

Los [hosts](../hosts/compose.ts) combinan la autenticación del perfil y la búsqueda o creación del usuario interno en `resolveCurrentUser(request)`. [createApi](createApi.ts) recibe esta función y los casos de uso de categorías. Ambas rutas devuelven JSON con `Cache-Control: private, no-store` y responden 401 si falla la identificación.

[validateJson](validateJson.ts) exige `application/json` y valida el cuerpo con Zod. Cada ruta puede especificar su mensaje de error 400 y leer los datos tipados con `c.req.valid("json")`.

| Ruta | Resultado | Errores de entrada |
| --- | --- | --- |
| `GET /api/categories` | 200 con la lista del propietario ordenada por nombre | — |
| `POST /api/categories` | 201 con la categoría creada | 400 por JSON o datos inválidos, 409 por nombre repetido del propietario, 415 si el tipo no es application/json |

El cuerpo de creación solo admite `{"name":"Medicina"}`. Los [contratos](../contracts/) excluyen `ownerId`. Las respuestas de error contienen un campo `error` de texto.
