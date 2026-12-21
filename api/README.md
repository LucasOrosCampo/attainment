# API de Attainment

La API expondrá las rutas de Hono bajo `/api`. Las reglas de estudio y los contratos HTTP serán comunes a los tres perfiles. Cada punto de entrada configurará la identidad y el almacenamiento según el [ADR 0002](../docs/adr/0002-perfiles-de-despliegue.md).

| Perfil | Ejecución | Identidad | Datos |
| --- | --- | --- | --- |
| Local personal | Node.js en `127.0.0.1` | Propietario local | SQLite en el equipo |
| Servidor propio | Node.js detrás de HTTPS | Token de acceso validado | SQLite en un volumen persistente |
| ChatGPT Sites | Cloudflare Worker | Usuario autenticado por Sites | D1 |

Las dos entradas de Node.js compartirán la apertura de SQLite y las migraciones. La entrada de Sites recibirá la conexión a D1 desde la plataforma. Cada despliegue deberá servir la [interfaz web](../web/) y la API bajo el mismo origen.
