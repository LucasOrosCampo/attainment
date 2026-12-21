# API HTTP

[createApi](createApi.ts) recibe la función de identificación y los casos de uso que construyen los [hosts](../hosts/). El middleware resuelve el usuario interno. Ambas rutas devuelven JSON con `Cache-Control: private, no-store` y responden 401 si falla la identificación.

| Ruta | Resultado | Errores de entrada |
| --- | --- | --- |
| `GET /api/categories` | 200 con la lista del propietario ordenada por nombre | — |
| `POST /api/categories` | 201 con la categoría creada | 400 por JSON o datos inválidos, 409 por nombre repetido del propietario, 415 si el tipo no es application/json |

El cuerpo de creación solo admite `{"name":"Medicina"}`. Los [contratos](../contracts/) excluyen `ownerId`. Las respuestas de error contienen un campo `error` de texto.
