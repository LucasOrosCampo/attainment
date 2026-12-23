# Attainment

Aplicación de estudio y preparación de exámenes. La versión de escritorio está implementada. En la [biblioteca web](web/) puedes crear, buscar, editar y eliminar categorías con iconos y colores. Dentro de cada categoría puedes organizar las unidades de estudio y recorrerlas en el orden que elijas.

| Directorio | Responsabilidad |
| --- | --- |
| [desktop/](desktop/) | Aplicación WPF en C# con sus pruebas |
| [core/](core/) | Dominio y casos de uso por módulo |
| [contracts/](contracts/) | Datos de entrada y salida compartidos y sus esquemas de validación |
| [api/](api/) | Rutas HTTP de Hono |
| [web/](web/) | Interfaz de React y Vite |
| [infrastructure/](infrastructure/) | Adaptadores de persistencia e identidad |
| [hosts/](hosts/) | Composición y arranque de cada modalidad |
| [deploy/](deploy/) | Empaquetado y aprovisionamiento |
| [docs/adr/](docs/adr/) | Decisiones de arquitectura |

## Escritorio

En Windows, abre [desktop/attainment.sln](desktop/attainment.sln). Para que la CLI de .NET encuentre [global.json](desktop/global.json), ejecuta los comandos desde `desktop/`.

```sh
cd desktop
dotnet test attainment.sln
dotnet run --project attainment/attainment.csproj
```

## Attainment Web

Los perfiles local, cloud y Sites comparten la API HTTP. En el modo autónomo, el navegador ejecutará los mismos casos de uso y guardará los datos en IndexedDB.

- [ADR 0001 · Stack web y estrategia de portabilidad](docs/adr/0001-attainment-web-stack.md)
- [ADR 0002 · Perfiles de despliegue](docs/adr/0002-perfiles-de-despliegue.md)
- [ADR 0003 · Composición por perfil y ejecución autónoma](docs/adr/0003-composicion-por-perfil.md)

### Probar la biblioteca en tu ordenador

Con Node.js 24, ejecuta desde la raíz del repositorio

```sh
npm ci
npm run local
```

Abre <http://127.0.0.1:3000/biblioteca>. El comando compila la interfaz y sirve la web y la API en el mismo puerto. Después puedes usar `npm run start:local` para volver a abrir la versión compilada. Repite `npm run local` si has cambiado el código de la web.

La biblioteca empieza vacía en una instalación nueva. El host aplica las migraciones al arrancar. Las categorías y unidades existentes conservan sus datos. Abre una categoría y elige «Nueva unidad» para añadir el primer tema.

[Ver la biblioteca](docs/library/categorias.png) · [Editar una categoría](docs/library/editar.png) · [Organizar unidades](docs/units/categoria.png) · [Abrir una unidad](docs/documents/documentos.png)

### Probar PDF y OCR

Abre una unidad y añade [este PDF de ejemplo](test/fixtures/mixto.pdf). La primera página contiene texto y la segunda es un escaneo. En el [visor](docs/documents/visor.png), busca «pulmones» y pulsa Intro para abrir la [página reconocida por OCR](docs/documents/ocr.png). Al volver a abrir el documento se recupera la última página.

El host Node incluye PDF.js y Tesseract con modelos locales de español e inglés. Al terminar la instalación puedes procesar documentos sin conexión. Para conservar una copia de la biblioteca, detén el host y copia toda la carpeta `DATA_DIR` (por defecto `~/.attainment-web`), incluidos `attainment.db` y `documents/`. La carpeta contiene documentos y texto legible. Guárdala en un lugar privado.

### Desarrollo y pruebas

Usa Node.js 24 y npm desde la raíz del repositorio. Los workspaces comparten un único lockfile. Node ejecuta TypeScript ESM directamente.

```sh
npm ci
npm run check
npm test
npm run start:local
```

El primer control valida TypeScript estricto en el servidor y en el navegador. El script de pruebas empaqueta el Worker antes de que Vitest compruebe los casos de uso, la compilación para navegador, SQLite temporal y D1 en Miniflare. El simulador necesita abrir puertos locales.

Para abrir la interfaz en desarrollo, ejecuta `npm run dev:web` en otra terminal desde la raíz y visita <http://127.0.0.1:5173/>. Con `npm run build:web` puedes generar la versión de producción en `web/dist/`.

En otra terminal, crea y consulta una categoría.

```sh
curl --json '{"name":"Medicina"}' http://127.0.0.1:3000/api/categories
curl http://127.0.0.1:3000/api/categories
```

El perfil local guarda los datos en `~/.attainment-web/attainment.db`. Consulta la [configuración de los hosts](hosts/), el [contrato HTTP](api/), las [migraciones](infrastructure/) y el [empaquetado de Sites](deploy/).

### Instalación local en Windows 11

Descarga el instalador Windows x64 desde [GitHub Releases](https://github.com/LucasOrosCampo/attainment/releases) y sigue la [guía de instalación y prueba](deploy/windows/PRUEBA.md). El instalador incluye Node, SQLite y los recursos de OCR. En el host local puedes configurar OpenAI desde Ajustes. En Windows, la clave se cifra con DPAPI para la cuenta actual. En otros sistemas, la clave introducida desde Ajustes dura hasta cerrar el host.

### IA en el servidor Node

En Ajustes puedes elegir y guardar un modelo para este navegador. Si el modelo guardado desaparece del catálogo, tendrás que elegir otro. El catálogo muestra los modelos configurados en el servidor. El límite de dos generaciones simultáneas se aplica desde antes de leer el documento.

* Para uso local, inicia Ollama con `OLLAMA_NO_CLOUD=1` en el proceso **de Ollama** y ejecuta `ollama pull qwen2.5:7b`. Attainment consulta el servicio de confianza en 127.0.0.1:11434. Define `OLLAMA_MODELS` en el servidor de Attainment para indicar los modelos instalados, separados por comas. En el host local se activa Ollama al definir esa variable.
* En el host cloud, para activar OpenAI configura tanto `OPENAI_MODELS=gpt-4o-mini` como `OPENAI_API_KEY` en el servidor. Usa modelos compatibles con Chat Completions y JSON. No uses variables VITE_ para claves. Cada generación externa necesita autorización y puede tener coste. El servidor solicita store=false. Se aplican las políticas de retención del proveedor.
* Reinicia el host tras cambiar variables. Sites no configura IA por defecto. En cloud las credenciales se comparten entre los usuarios autorizados del servidor. Configura límites de gasto y de peticiones antes de abrir el acceso.

El servidor valida modelo y permisos y envía solo las páginas elegidas como texto, con su numeración, junto a instrucciones fijas. Confía únicamente en un servicio Ollama administrado por ti. La comprobación de modelos instalados no puede garantizar la conducta del servicio. No hay redirecciones ni cambio automático de proveedor. Se admiten dos llamadas simultáneas por proceso, hasta 120 s, 12 000 caracteres de entrada serializada y 128 KiB de respuesta. Divide documentos grandes por páginas. Los reintentos son manuales para evitar repetir cargos. Una cita comprobada no garantiza que la interpretación sea correcta.

### Del PDF a Anki

En la unidad, abre **Crear con IA**, elige documento, modelo, páginas y cantidad. Comprueba el anverso, el reverso y la cita de cada propuesta. Puedes editarla o descartarla antes de guardar. La unidad conserva las tarjetas con una copia del nombre y la cita aunque elimines el PDF.

**Exportar a Anki** descarga texto UTF-8 tabulado. En Anki de escritorio, abre Archivo → Importar y conserva la columna GUID como identificador de nota. Asigna las otras dos columnas al anverso y al reverso, con HTML desactivado. Elige el tipo Básico si tu instalación traduce el tipo Basic. Al importar de nuevo con la opción de actualizar notas existentes, Anki reconoce cada nota por su identificador, incluso si comparte pregunta con otra. El archivo incluye el contenido de las tarjetas. El historial de repasos y los PDF se quedan en Attainment.

### Repaso espaciado

La sección Tarjetas reúne los mazos de tus unidades. También puedes crear tarjetas a mano sin IA. **Repasar ahora** abre las pendientes y las nuevas. Muestra la respuesta con Espacio, luego valora el recuerdo con 1 (Otra vez), 2 (Difícil), 3 (Bien) o 4 (Fácil). El servidor usa FSRS sin variación aleatoria para calcular el próximo repaso y guarda cada valoración al momento. Cada sesión recoge las tarjetas disponibles al empezar. Las que vuelvan a vencer estarán en la siguiente sesión. Puedes deshacer la última valoración durante la sesión. La práctica libre mantiene las fechas.

Las tarjetas suspendidas conservan el progreso. Reiniciarlo devuelve la tarjeta al estado de nueva. Los cambios de contenido conservan el historial de programación. El repaso es independiente de Anki de escritorio y no sincroniza con AnkiWeb.

### Exámenes QCM

En **Nuevo examen** selecciona un documento de la unidad y las páginas de origen. Se guardará un cuestionario con cuatro opciones por pregunta y una sola respuesta correcta. El servidor comprueba que la cita de cada pregunta figure en la página, pero la IA puede interpretar mal el texto. Contrasta las explicaciones con el PDF.

Cada acierto suma un punto y los fallos no restan. Completa todas las preguntas para enviar el intento. Solo se guardan los intentos entregados. En **Historial de intentos** puedes revisar la corrección, la explicación y la cita. Eliminar el examen borra también su historial.
