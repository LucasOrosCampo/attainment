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

La biblioteca empieza vacía en una instalación nueva. El host aplica las migraciones al arrancar. Las categorías existentes conservan sus datos y empiezan sin unidades. Abre una categoría y elige «Nueva unidad» para añadir el primer tema.

[Ver la biblioteca](docs/library/categorias.png) · [Editar una categoría](docs/library/editar.png) · [Organizar unidades](docs/units/categoria.png) · [Abrir una unidad](docs/units/unidad.png)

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
