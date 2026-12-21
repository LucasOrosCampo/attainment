# ADR 0001 · Stack inicial de Attainment Web

**Fecha** 19 de diciembre de 2026  
**Estado** Selección inicial, pendiente de validar con un despliegue de prueba  
**Alcance** Nueva aplicación web. La aplicación de escritorio en C# y XAML queda fuera de esta decisión.

El [ADR 0003](0003-composicion-por-perfil.md) amplía esta decisión con la composición por perfil y la ejecución autónoma en el navegador.

## Contexto

La primera versión permitirá definir un objetivo de estudio, planificar sesiones y evaluar el progreso mediante exámenes. Más adelante podrá incorporar exploración de temas y seguimiento de competencias.

El primer alojamiento será ChatGPT Sites. El objetivo es poder trasladar la aplicación y los datos a un servidor propio sin reescribir la interfaz ni las reglas de negocio.

## Decisión

Construir un monolito modular en TypeScript estricto. Organizar el código por capacidades de negocio, inicialmente planificación y evaluación. Cada módulo controla sus escrituras y expone contratos explícitos. Las reglas de estudio se mantienen independientes de React, Hono y del proveedor de alojamiento.

| Área | Elección | Motivo |
| --- | --- | --- |
| Interfaz | React SPA, Vite, Tailwind CSS y shadcn/ui | Aplicación interactiva sin necesidad inicial de renderizado en servidor |
| Navegación | TanStack Router | Rutas y filtros de URL tipados |
| Formularios | React Hook Form y Zod | Mantener el borrador local y validar entradas |
| Datos remotos | TanStack Query | Identificar consultas por sus dependencias y controlar su caché |
| API HTTP | Hono y Zod | Compartir rutas y validación entre Worker y Node.js |
| Persistencia | Drizzle ORM y migraciones SQL versionadas | Reutilizar el esquema SQLite en ambos entornos cuando sea compatible |
| Pruebas | Vitest y Playwright | Probar reglas, adaptadores y flujos completos |

## Entornos

El [ADR 0002](0002-perfiles-de-despliegue.md) amplía esta decisión y distingue el uso local personal del alojamiento compartido en un servidor propio.

| Componente | ChatGPT Sites | Servidor propio |
| --- | --- | --- |
| Ejecución | Cloudflare Worker con entrada fetch | Node.js con Docker Compose |
| Datos | D1 | SQLite en volumen persistente |
| Adjuntos, cuando se necesiten | R2 | Sistema de archivos persistente |
| Identidad | Inicio de sesión de ChatGPT | Proveedor OIDC por elegir |

Mantener un identificador de usuario interno y asociarlo a la identidad externa. Encapsular la conexión, las operaciones atómicas, la identidad y los archivos en adaptadores. D1 y SQLite requieren pruebas independientes, especialmente para escrituras múltiples y migraciones.

## Primer caso de prueba

Al cambiar la fecha del examen o las horas disponibles, el servidor recalcula la propuesta de calendario. El título del plan sigue siendo editable durante la consulta.

- React Hook Form conserva el borrador. TanStack Query conserva la propuesta calculada.
- La clave de consulta incluye todas las entradas relevantes del cálculo. El título queda fuera si no afecta al resultado.
- Si dos respuestas llegan en orden inverso, la pantalla muestra únicamente la propuesta correspondiente a las entradas actuales. El título editado se conserva.
- Al guardar, el servidor valida la propuesta contra las entradas vigentes.

Reservar XState para flujos con transiciones complejas y RxJS para dependencias temporales que justifiquen su coste. Ninguno es una dependencia inicial.

## Consecuencias y validación

El coste de la portabilidad es mantener dos entradas de servidor y probar dos adaptadores de datos. Antes de ampliar el producto, ejecutar el mismo flujo de creación, recálculo y guardado de un plan en ambos entornos. Verificar que el Worker sirve la interfaz y la API bajo el mismo origen.

Incluir exportación e importación de datos en JSON versionado y conservar los adjuntos por separado. Comprobar la restauración en una instalación vacía comparando planes, sesiones, exámenes y sus relaciones. Una copia del código no incluye los datos.

Si cambia una decisión principal, registrar el motivo en un nuevo ADR y enlazarlo desde este documento.
