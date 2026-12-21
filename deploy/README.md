# Empaquetado y despliegue

- [docker/](docker/) contendrá la definición de la imagen de Node.js, la configuración de Compose y el montaje del volumen de datos para el servidor propio.
- [sites/](sites/) contendrá las instrucciones de empaquetado del Worker, los recursos estáticos y las migraciones de D1.

Los [hosts](../hosts/) elegirán las dependencias al arrancar. Esta carpeta reunirá las herramientas que preparan y despliegan los artefactos de cada entorno.
