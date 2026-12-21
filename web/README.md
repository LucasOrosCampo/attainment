# Interfaz web

El workspace `@attainment/web` usa React, Vite y TypeScript estricto. Instala las dependencias con `npm ci` desde la raíz del repositorio con Node.js 24. Ejecuta los comandos siguientes desde esa misma carpeta.

| Comando | Resultado |
| --- | --- |
| `npm run dev:web` | Servidor de desarrollo en <http://127.0.0.1:5173/> |
| `npm run check` | Comprobación de tipos del servidor y del navegador |
| `npm run build:web` | Comprobación de tipos del cliente y compilación en `web/dist/` |
| `npm run preview:web` | Vista previa local de los archivos compilados |

La portada funciona por sí sola. Para probar la API durante el desarrollo, ejecuta `npm run start:local` en otra terminal. Vite comprueba el host y el origen antes de reenviar `/api/*` a la API local, que por defecto escucha en `http://127.0.0.1:3000`. El proxy solo se activa en desarrollo.

Si cambias el puerto de la API, define el mismo valor de `PORT` en ambas terminales antes de arrancar cada proceso. Por ejemplo, en Bash ejecuta `PORT=3100 npm run start:local` en una terminal y `PORT=3100 npm run dev:web` en la otra. Vite sigue escuchando en el puerto 5173. Puedes consultar <http://127.0.0.1:5173/api/categories>.

## Estructura

- [main.tsx](src/main.tsx) comparte un único `QueryClient` entre React Query y el contexto de TanStack Router.
- [routes.tsx](src/routes.tsx) declara la ruta inicial y la página para rutas desconocidas. El árbol de rutas se define en código.
- [index.css](src/index.css) configura Tailwind CSS y las variables de tema de shadcn/ui. [components.json](components.json) define los alias para añadir componentes desde `web/`. El alias `@/` apunta a `web/src/`.

## Acceso a datos

El [host](../hosts/) elegirá cómo acceder a los casos de uso mediante una interfaz común.

- En local, cloud y Sites, el cliente HTTP usará rutas relativas como `/api/categories` bajo el mismo origen.
- En modo autónomo, el cliente invocará [los casos de uso](../core/) en el navegador y recibirá los mismos [datos de salida](../contracts/).

El punto de entrada autónomo se ocupará del arranque sin conexión. La interfaz compartida debe poder renderizarse sin importar los controladores de Hono ni las dependencias de Node.js.
