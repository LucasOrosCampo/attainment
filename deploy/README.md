# Empaquetado y despliegue

Desde la raíz, ejecuta `npm run build:sites`. [El script](sites/build-sites.mjs) empaqueta el Worker con esbuild para un entorno web y copia las migraciones SQL y sus metadatos. Genera `dist/server/index.js` y `dist/drizzle/`. El comando solo prepara artefactos locales.

Para una futura publicación en Sites usa la raíz del repositorio como raíz del proyecto. En la copia de despliegue configura el manifiesto privado `.openai/hosting.json` con el identificador asignado y el binding de D1.

```json
{
  "project_id": "<id-asignado-por-sites>",
  "d1": "DB"
}
```

Antes de publicar, verifica que Sites aplica las migraciones, que el Worker solo es accesible a través de la plataforma y que esta elimina o sustituye cualquier cabecera `oai-authenticated-user-id` enviada por el cliente. Comprueba que el identificador es estable y único por visitante dentro del sitio y que las peticiones anónimas llegan sin esa cabecera. Miniflare simula la cabecera y la base de datos. La protección real depende de Sites.

[docker/](docker/) queda reservado para el futuro empaquetado de Node.js.
