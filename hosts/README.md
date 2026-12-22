# Puntos de entrada

Cada perfil selecciona los adaptadores de [infraestructura](../infrastructure/), construye los [casos de uso](../core/) y conectará la [web](../web/) con ellos. Las entradas de servidor y navegador se compilarán por separado para mantener las credenciales y los controladores del servidor fuera del cliente.

| Perfil | Arranque | Datos | Identidad | Acceso desde la web |
| --- | --- | --- | --- | --- |
| [local](local/) | Node.js en `127.0.0.1` | SQLite en el equipo | Propietario local | HTTP |
| [cloud](cloud/) | Node.js detrás de HTTPS | SQLite en volumen persistente | OIDC | HTTP |
| [sites](sites/) | Cloudflare Worker | D1 | Identidad de Sites | HTTP |
| [standalone](standalone/) | Navegador con PWA | IndexedDB | Propietario local | Llamada directa |

Los tres primeros perfiles montan la [API](../api/) en `/api`. La web usa el mismo origen que la API. El perfil autónomo preparará la caché de la aplicación para poder abrirla después de apagar el servidor de instalación. El [ADR 0003](../docs/adr/0003-composicion-por-perfil.md) describe cómo validar ese arranque.

## En tu ordenador

```sh
npm run local
```

Abre <http://127.0.0.1:3000/biblioteca> para gestionar las categorías. El comando compila la web y arranca el servidor. Con `npm run start:local`, Node sirve la compilación existente de `web/dist/` si existe. Sin esa carpeta, arranca la API para trabajar con Vite.

Abre <http://127.0.0.1:3000/api/categories> para ver la lista en JSON. Para añadir una categoría desde otra terminal puedes usar

```sh
curl --json '{"name":"Medicina"}' http://127.0.0.1:3000/api/categories
```

El servidor acepta un único propietario local. Solo escucha en 127.0.0.1 y comprueba el host y el origen del navegador. Cualquier proceso local con acceso a ese puerto puede usar la API. Reserva este modo para un equipo de confianza y evita publicarlo mediante un proxy.

Los datos se guardan en `~/.attainment-web/attainment.db`. Puedes cambiar el directorio con `DATA_DIR` y el puerto con `PORT`. Para hacer una copia, detén el proceso y copia el directorio completo.

## En un servidor propio para varios usuarios

Configura las variables del proceso y ejecuta `npm run start:cloud`.

| Variable | Valor |
| --- | --- |
| `DATA_DIR` | Directorio persistente de la instancia, separado del perfil local |
| `OIDC_ISSUER` | URL HTTPS exacta del emisor del token |
| `OIDC_AUDIENCE` | Audiencia de la API de Attainment |
| `OIDC_JWKS_URL` | URL HTTPS de claves públicas publicada por ese emisor |
| `PORT` | Puerto interno, por defecto 3000 |

Usa una sola instancia con disco persistente y termina HTTPS en el proxy. El servidor escucha en todas las interfaces. Limita el acceso directo al puerto interno. El cliente debe enviar un token de acceso JWT firmado con RS256 o ES256 en `Authorization: Bearer <token>`. El proveedor debe emitir una audiencia específica para la API. La configuración de inicio de sesión del navegador depende del proveedor elegido.

El perfil cloud escucha en `0.0.0.0`. La configuración se valida antes de abrir SQLite. El token debe incluir `sub` y `exp`. Este perfil ignora las cabeceras de identidad de Sites.

## En ChatGPT Sites

[El Worker](sites/index.ts) recibe el binding D1 `DB` y obtiene el identificador de visitante de `oai-authenticated-user-id`. Consulta los [requisitos de confianza y empaquetado](../deploy/).

## Composición

[compose.ts](compose.ts) conecta los repositorios con el núcleo y la API. [node/](node/) comparte el arranque HTTP y la apertura de SQLite entre local y cloud. Sites importa solo los adaptadores de D1 y de la plataforma.
