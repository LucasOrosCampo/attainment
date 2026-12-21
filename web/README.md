# Interfaz web

El workspace `@attainment/web` usa React, Vite y TypeScript estricto. Instala las dependencias con `npm ci` desde la raíz del repositorio con Node.js 24. Ejecuta los comandos siguientes desde esa misma carpeta.

| Comando | Resultado |
| --- | --- |
| `npm run dev:web` | Servidor de desarrollo en <http://127.0.0.1:5173/> |
| `npm run check` | Comprobación de tipos del servidor y del navegador |
| `npm run build:web` | Comprobación de tipos del cliente y compilación en `web/dist/` |
| `npm run preview:web` | Vista previa local de los archivos compilados |

La portada funciona por sí sola. Para probar la API durante el desarrollo, ejecuta `npm run start:local` en otra terminal. Vite reenvía `/api/*` a `http://127.0.0.1:3000` y comprueba el host y el origen antes de adaptar las cabeceras a la API local. Puedes consultar <http://127.0.0.1:5173/api/categories>. El proxy solo se activa en desarrollo.

## Estructura

- [main.tsx](src/main.tsx) comparte un único `QueryClient` entre React Query y el contexto de TanStack Router.
- [routes.tsx](src/routes.tsx) declara la ruta inicial y la página para rutas desconocidas. El árbol de rutas se define en código.
- [index.css](src/index.css) configura Tailwind CSS y las variables de tema de shadcn/ui. [components.json](components.json) define los alias para añadir componentes desde `web/`. El alias `@/` apunta a `web/src/`.

## Acceso a datos

El [host](../hosts/) elegirá cómo acceder a los casos de uso mediante una interfaz común.

- En local, cloud y Sites, el cliente HTTP usará rutas relativas como `/api/categories` bajo el mismo origen.
- En modo autónomo, el cliente invocará [los casos de uso](../core/) en el navegador y recibirá los mismos [datos de salida](../contracts/).

El punto de entrada autónomo se ocupará del arranque sin conexión. La interfaz compartida debe poder renderizarse sin importar los controladores de Hono ni las dependencias de Node.js.
