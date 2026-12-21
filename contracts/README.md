# Contratos de intercambio

El módulo `@attainment/contracts/categories` exporta los esquemas Zod `createCategoryRequest`, `categoryDto` y `categoryList` y sus tipos inferidos `CreateCategoryRequest`, `CategoryDto` y `CategoryList`. Cada elemento de la lista contiene únicamente un UUID en `id` y el texto `name`.

La [API](../api/) valida las entradas con estos esquemas. La futura [interfaz](../web/) podrá validar las respuestas con el mismo paquete, que solo depende de Zod.
