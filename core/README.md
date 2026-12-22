# Dominio y aplicación

Cada capacidad agrupa las reglas de dominio y los casos de uso que necesitan esas reglas.

- [Categorías](categories/application/) expone `createCategory`, `listCategories`, `updateCategory` y `deleteCategory`. El [dominio](categories/domain/category.ts) elimina espacios exteriores y exige de 1 a 100 caracteres. También valida el color y el icono. El repositorio limita las operaciones al propietario, ordena por nombre y detecta duplicados al crear o editar.
- [Unidades](units/application/) expone `unitActions` para listar, crear, editar, eliminar y reordenar las unidades de una categoría. Cada operación recibe el propietario y la categoría. El título es obligatorio y la descripción es opcional.
- [Identidad](identity/application/) expone `resolveUser`. Si la identidad es nueva, intenta insertarla y lee el ID definitivo incluso si otra petición la registró primero.

Los [hosts](../hosts/) inyectan los repositorios. Los casos de uso devuelven datos y errores independientes de HTTP. Las [pruebas unitarias](../test/core.test.ts) muestran cómo ejecutarlos directamente sin servidor ni base de datos.
