# Interfaz web

El workspace `@attainment/web` usa React, Vite y TypeScript estricto. Instala las dependencias con `npm ci` desde la raíz del repositorio con Node.js 24. Ejecuta los comandos siguientes desde esa misma carpeta.

| Comando | Resultado |
| --- | --- |
| `npm run local` | Compila y sirve la interfaz con SQLite y la API en <http://127.0.0.1:3000/biblioteca> |
| `npm run dev:web` | Servidor de desarrollo en <http://127.0.0.1:5173/> |
| `npm run check` | Comprobación de tipos del servidor y del navegador |
| `npm run build:web` | Comprobación de tipos del cliente y compilación en `web/dist/` |
| `npm run preview:web` | Vista previa estática de los archivos compilados, sin API |

La portada funciona por sí sola. Para probar la API durante el desarrollo, ejecuta `npm run start:local` en otra terminal. Vite comprueba el host y el origen antes de reenviar `/api/*` a la API local, que por defecto escucha en `http://127.0.0.1:3000`. El proxy solo se activa en desarrollo.

Si cambias el puerto de la API, define el mismo valor de `PORT` en ambas terminales antes de arrancar cada proceso. Por ejemplo, en Bash ejecuta `PORT=3100 npm run start:local` en una terminal y `PORT=3100 npm run dev:web` en la otra. Vite sigue escuchando en el puerto 5173. Puedes consultar <http://127.0.0.1:5173/api/categories>.

## Biblioteca

En la [biblioteca vacía](../docs/library/vacia.png), elige «Nueva categoría» e introduce un nombre. Puedes seleccionar uno de seis colores y doce iconos. Busca por nombre con o sin tildes. El lápiz permite [editar](../docs/library/editar.png) y la papelera pide [confirmación](../docs/library/eliminar.png). El borrado es permanente.

[Escritorio](../docs/library/categorias.png) · [Tablet](../docs/library/tablet.png) · [Móvil](../docs/library/movil.png)

### Unidades de estudio

Abre una categoría y pulsa «Nueva unidad». Introduce un título de hasta 150 caracteres y, si quieres, una descripción de hasta 2000. Las unidades nuevas aparecen al final. Puedes cambiar el orden con «Subir» y «Bajar» mediante ratón, pantalla táctil o teclado. Con el teclado, usa Tab para llegar a la flecha e Intro o Espacio para mover la unidad.

Abre una [unidad](../docs/documents/documentos.png) para leer la descripción, editarla o pasar a la anterior o siguiente. La ruta de navegación te permite volver a la categoría o a Biblioteca. Puedes guardar la URL de una unidad aunque cambies su título o posición.

Las escrituras de una misma categoría se ejecutan en serie aunque cambies de página. Si otra pestaña ha cambiado la lista mientras la reordenas, la aplicación avisa y consulta el orden actual para que revises el cambio antes de repetirlo.

La papelera de cada unidad pide confirmación. Solo puedes eliminar una categoría cuando esté vacía.

[Categoría vacía](../docs/units/vacia.png) · [Unidades](../docs/units/categoria.png) · [Edición](../docs/units/editar.png) · [Tablet](../docs/units/tablet.png) · [Móvil](../docs/units/movil.png)

### Documentos de una unidad

1. Pulsa «Añadir PDF» o arrastra uno o varios archivos. Cada archivo se procesa por separado. Si falla la respuesta, usa «Reintentar importación» en la misma vista para reutilizar la clave del intento.
2. En modo automático, PDF.js lee el texto y Tesseract reconoce las páginas sin texto y los posibles escaneos con un encabezado corto. Si hay una capa de texto defectuosa o páginas que combinan texto e imágenes, puedes marcar «Aplicar OCR a todas las páginas» antes de importar.
3. Pulsa el título para abrir el visor. Usa las flechas, escribe el número de página o cambia el zoom. Pulsa el porcentaje para volver al ajuste original. Busca en el texto extraído, selecciona una página con resultados o pulsa Intro para ir a la siguiente.
4. Cada página indica si el texto procede del PDF o del OCR. El reconocimiento puede equivocarse, especialmente con escritura a mano, tablas o imágenes borrosas. Contrasta los datos con el original.
5. Pulsa Escape para volver a la unidad. Puedes renombrar, descargar y eliminar cada documento. Eliminarlo borra también el texto y la posición de lectura. Si el almacenamiento rechaza el borrado, se muestra «Eliminación pendiente» y podrás volver a intentarlo. Solo puedes borrar unidades vacías.

[Lista](../docs/documents/documentos.png) · [Visor](../docs/documents/visor.png) · [Búsqueda en OCR](../docs/documents/ocr.png) · [Móvil](../docs/documents/movil.png)

## Navegación y apariencia

En [Inicio](../docs/design/inicio.jpg) puedes abrir las secciones desde la barra lateral o los accesos rápidos. Por debajo de 64 rem, la barra se convierte en un [menú táctil](../docs/design/menu-tablet.jpg) y la [portada](../docs/design/movil.jpg) se adapta al ancho disponible. Plan de estudio, Tarjetas, Exámenes y Progreso tienen rutas propias y muestran «Próximamente» hasta que se conecten sus datos.

Abre el [buscador de secciones](../docs/design/busqueda.png) con la lupa, `Ctrl+K` o `⌘+K`. Puedes escribir sin tildes, desplazarte con las flechas, abrir una sección con Intro y cerrar con Escape.

En Ajustes puedes elegir el tema claro, oscuro o del sistema y la barra lateral compacta. Las preferencias se guardan en el navegador cuando `localStorage` está disponible.

## Sistema de diseño

Con `npm run dev:web`, abre [Sistema de diseño](http://127.0.0.1:5173/design-system) en el menú. Esta galería solo está disponible en desarrollo. Utiliza los [componentes compartidos](src/components/ui/) y las variables de [index.css](src/index.css). DM Sans y Newsreader se sirven localmente.

- [Tema claro](../docs/design/sistema-claro.png) · Deja el campo Nombre vacío y mueve el foco para ver el mensaje de validación.
- [Tema oscuro](../docs/design/sistema-oscuro.png) · Escribe un nombre y cambia el tema con el botón de la cabecera.

## Estructura

- [main.tsx](src/main.tsx) comparte un único `QueryClient` entre React Query y el contexto de TanStack Router.
- [navigation.ts](src/navigation.ts) reúne las rutas, etiquetas e iconos que comparten el menú, el buscador y la portada.
- [routes.tsx](src/routes.tsx) monta las páginas dentro de [AppLayout](src/components/app-layout.tsx) y gestiona las rutas desconocidas.
- [index.css](src/index.css) configura Tailwind CSS y las variables de tema de shadcn/ui. [components.json](components.json) define los alias para añadir componentes desde `web/`. El alias `@/` apunta a `web/src/`.

## Acceso a datos

Biblioteca recibe los clientes de [categorías](src/lib/categories.ts), [unidades](src/lib/units.ts) y [documentos](src/lib/documents.ts) a través del contexto del router. Tras cada escritura confirmada, la interfaz actualiza la lista en la caché de TanStack Query y la vuelve a consultar en segundo plano.

- El cliente HTTP usa rutas relativas como `/api/categories`. En local el servidor sirve también la web. Cloud requiere integrar la identidad OIDC del navegador y Sites requiere empaquetar los archivos estáticos.
- En modo autónomo, el cliente invocará [los casos de uso](../core/) en el navegador y recibirá los mismos [datos de salida](../contracts/).

El punto de entrada autónomo se ocupará del arranque sin conexión. La interfaz compartida debe poder renderizarse sin importar los controladores de Hono ni las dependencias de Node.js.
