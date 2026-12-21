# Attainment

Aplicación de estudio y preparación de exámenes.

| Directorio | Contenido |
| --- | --- |
| [desktop/](desktop/) | Aplicación de escritorio existente en C# y WPF, con sus pruebas |
| [api/](api/) | Estructura prevista para la API de TypeScript con Hono y Drizzle |
| [web/](web/) | Estructura prevista para la interfaz de React y Vite |
| [docs/adr/](docs/adr/) | Decisiones de arquitectura |

## Escritorio

En Windows, abre [desktop/attainment.sln](desktop/attainment.sln). Para que la CLI de .NET encuentre [global.json](desktop/global.json), ejecuta los comandos desde `desktop/`.

```sh
cd desktop
dotnet test attainment.sln
dotnet run --project attainment/attainment.csproj
```

## Attainment Web

El diseño prevé un monolito modular con una interfaz web y una API común para tres perfiles de despliegue. Los directorios `api/` y `web/` contienen por ahora la documentación de cada componente.

- [ADR 0001 · Stack web y estrategia de portabilidad](docs/adr/0001-attainment-web-stack.md)
- [ADR 0002 · Perfiles de despliegue](docs/adr/0002-perfiles-de-despliegue.md)
