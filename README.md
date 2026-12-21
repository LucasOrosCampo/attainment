# Attainment

Aplicación de estudio y preparación de exámenes. La versión de escritorio está implementada. La versión web se encuentra en fase de diseño y sus directorios documentan la estructura prevista.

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

Los perfiles local, cloud y Sites compartirán la API HTTP. En el modo autónomo, el navegador ejecutará los mismos casos de uso y guardará los datos en IndexedDB.

- [ADR 0001 · Stack web y estrategia de portabilidad](docs/adr/0001-attainment-web-stack.md)
- [ADR 0002 · Perfiles de despliegue](docs/adr/0002-perfiles-de-despliegue.md)
- [ADR 0003 · Composición por perfil y ejecución autónoma](docs/adr/0003-composicion-por-perfil.md)
