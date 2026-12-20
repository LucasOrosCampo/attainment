# Attainment Web

La primera parte ejecutable es la API de categorías. Los tres perfiles comparten las rutas y el esquema de datos. La interfaz React y los flujos de estudio quedan pendientes.

Usa Node.js 24 y ejecuta estos comandos desde `web/`.

```sh
npm ci
npm run check
npm test
```

Vitest comprueba la API cloud con tokens firmados y SQLite temporal. También ejecuta el Worker compilado en Miniflare con D1 local. El simulador necesita abrir puertos locales.

## En tu ordenador

```sh
npm run start:local
```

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

## En ChatGPT Sites con Cloudflare

Usa `web/` como raíz del proyecto de Sites. Registra la instalación en Sites y configura su propio manifiesto `.openai/hosting.json` en la copia de despliegue. Sustituye el identificador de ejemplo por el que asigne la plataforma.

```json
{
  "project_id": "<id-asignado-por-sites>",
  "d1": "DB"
}
```

Ejecuta `npm run build:sites`. Incluye `dist/server/index.js`, las migraciones de `dist/drizzle/` y el manifiesto en el paquete de publicación de Sites. El Worker confía en la identidad que Sites añade a las peticiones autenticadas. Solo debe ejecutarse detrás de esa plataforma. Las peticiones anónimas a los datos reciben HTTP 401 incluso en un sitio público.

## Migraciones

Edita `src/schema.ts`, ejecuta `npm run db:generate` y revisa el SQL y los metadatos de `drizzle/`. Conserva las migraciones anteriores. Node.js aplica los cambios al abrir la base y Sites los aplica durante el despliegue. Ejecuta las pruebas antes de publicar.
