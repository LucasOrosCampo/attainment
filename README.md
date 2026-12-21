# Attainment

Aplicación de estudio y preparación de exámenes. El repositorio contiene la versión de escritorio en C# y XAML.

## Attainment Web

Para la versión web se ha elegido un monolito modular en TypeScript con React, Hono y Drizzle. La arquitectura contempla tres perfiles de despliegue. La misma API podrá ejecutarse en el ordenador del usuario, en un servidor para varios usuarios o en ChatGPT Sites.

[ADR 0001 · Stack web y estrategia de portabilidad](docs/adr/0001-attainment-web-stack.md)

[ADR 0002 · Perfiles de despliegue](docs/adr/0002-perfiles-de-despliegue.md)
