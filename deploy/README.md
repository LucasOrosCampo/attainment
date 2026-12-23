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

## Publicar el instalador de Windows

Las etiquetas de versión activan [Attainment for Windows](../.github/workflows/windows-local.yml). El flujo compila con la versión de la etiqueta, instala y comprueba la aplicación en Windows, verifica que la desinstalación conserva los datos y publica el `.exe` y su suma SHA-256 en GitHub Releases.

Etiqueta un commit que ya esté en `main` como `v0.1.0` para una release estable. Para una versión de evaluación, usa una etiqueta como `v0.1.0-preview.1`. El flujo la marca como preliminar. Los builds de rama generan un artefacto de verificación.
