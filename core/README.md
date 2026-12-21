# Dominio y aplicación

Cada capacidad agrupa las reglas de dominio y los casos de uso que necesitan esas reglas.

- [Categorías](categories/application/) expone `createCategory` y `listCategories`. El [dominio](categories/domain/category.ts) elimina espacios exteriores y exige de 1 a 100 caracteres. El repositorio limita el listado al propietario, ordena por nombre y detecta duplicados al insertar.
- [Identidad](identity/application/) expone `resolveUser`. Si la identidad es nueva, intenta insertarla y lee el ID definitivo incluso si otra petición la registró primero.

Los [hosts](../hosts/) inyectan los repositorios. Los casos de uso devuelven datos y errores independientes de HTTP. Las [pruebas unitarias](../test/core.test.ts) muestran cómo ejecutarlos directamente sin servidor ni base de datos.
