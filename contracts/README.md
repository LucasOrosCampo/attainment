# Contratos de intercambio

El módulo `@attainment/contracts/categories` exporta los esquemas Zod `createCategoryRequest`, `updateCategoryRequest`, `categoryDto` y `categoryList` y sus tipos inferidos. Los datos públicos de cada categoría son `id` (UUID), `name`, `color` e `icon`. El cliente puede omitir color e icono al crear.

La [API](../api/) valida las entradas y la [interfaz](../web/) valida las respuestas con estos esquemas. Los valores permitidos de `categoryColors` y `categoryIcons` proceden del [dominio](../core/categories/domain/category.ts).
