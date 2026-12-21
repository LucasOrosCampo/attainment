# Interfaz web de Attainment

La aplicación React se compilará con Vite. Los tres perfiles de despliegue usarán la misma interfaz y llamarán a la [API](../api/) mediante rutas relativas como `/api/categories`. Así, el navegador podrá utilizar el origen desde el que se cargó la aplicación.

El perfil local del [ADR 0002](../docs/adr/0002-perfiles-de-despliegue.md) requiere que Node.js esté en ejecución en el equipo. Para estudiar sin servidor desde un iPad habría que añadir el arranque sin conexión, la ejecución local de las reglas de estudio y la persistencia en el navegador.
