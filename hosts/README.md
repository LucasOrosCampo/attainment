# Puntos de entrada

Cada perfil seleccionará los adaptadores de [infraestructura](../infrastructure/), construirá los [casos de uso](../core/) y conectará la [web](../web/) con ellos. Las entradas de servidor y navegador se compilarán por separado para mantener las credenciales y los controladores del servidor fuera del cliente.

| Perfil | Arranque | Datos | Identidad | Acceso desde la web |
| --- | --- | --- | --- | --- |
| [local](local/) | Node.js en `127.0.0.1` | SQLite en el equipo | Propietario local | HTTP |
| [cloud](cloud/) | Node.js detrás de HTTPS | SQLite en volumen persistente | OIDC | HTTP |
| [sites](sites/) | Cloudflare Worker | D1 | Identidad de Sites | HTTP |
| [standalone](standalone/) | Navegador con PWA | IndexedDB | Propietario local | Llamada directa |

Los tres primeros perfiles montarán la [API](../api/) bajo el mismo origen que la web. El perfil autónomo preparará la caché de la aplicación para poder abrirla después de apagar el servidor de instalación. El [ADR 0003](../docs/adr/0003-composicion-por-perfil.md) describe cómo validar ese arranque.
