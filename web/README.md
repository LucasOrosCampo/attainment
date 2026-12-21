# Interfaz web

La aplicación React se compilará con Vite. Las vistas y los formularios conservarán su estado de presentación. El [host](../hosts/) elegirá cómo acceder a los casos de uso mediante una interfaz común.

- En local, cloud y Sites, el cliente HTTP usará rutas relativas como `/api/categories` bajo el mismo origen.
- En modo autónomo, el cliente invocará [los casos de uso](../core/) en el navegador y recibirá los mismos [datos de salida](../contracts/).

El punto de entrada autónomo se ocupará del arranque sin conexión. La interfaz compartida debe poder renderizarse sin importar los controladores de Hono ni las dependencias de Node.js.

La API de categorías se ejecuta desde la [raíz del repositorio](../README.md#instalar-y-probar). Este directorio queda reservado para la interfaz.
