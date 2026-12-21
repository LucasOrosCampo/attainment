# ADR 0003 · Composición por perfil y ejecución autónoma

**Fecha** 21 de diciembre de 2026

**Estado** Composición de la API de categorías validada localmente en tres perfiles. Perfil autónomo pendiente.

## Contexto

Los tres perfiles del [ADR 0002](0002-perfiles-de-despliegue.md) exponen una API HTTP. En el perfil local, cerrar Node.js interrumpe el acceso a los datos. Para estudiar en un iPad con el servidor apagado, el navegador también debe poder ejecutar los casos de uso y guardar el progreso.

## Decisión

Mantener el monolito modular del [ADR 0001](0001-attainment-web-stack.md). Cada perfil tendrá un punto de composición en [hosts/](../../hosts/) que elegirá las dependencias de servidor y cliente que requiera. Los adaptadores reutilizables vivirán en [infrastructure/](../../infrastructure/) y el empaquetado en [deploy/](../../deploy/).

El dominio y los casos de uso permanecerán en [core/](../../core/). Tanto la [API](../../api/) como el cliente autónomo podrán invocarlos. Los [contratos](../../contracts/) describirán los datos intercambiados. La [interfaz](../../web/) recibirá un cliente que implemente las operaciones que necesita.

Por ejemplo, al cambiar la fecha de examen, la vista solicitará un nuevo calendario. En local, cloud o Sites, la petición llegará al caso de uso a través de Hono. En modo autónomo, la misma operación se ejecutará en el navegador con un repositorio de IndexedDB. Cada perfil conservará sus propios datos.

## Consecuencias y validación

- Comprobar que, con las mismas entradas, el cálculo del calendario produce el mismo resultado mediante HTTP y mediante una llamada directa.
- Verificar que la compilación para navegador excluye dependencias y credenciales de servidor.
- En el iPad, abrir la aplicación instalada, esperar a que el service worker esté activo y los recursos estén en caché, guardar un plan y cerrar la aplicación. Detener el servidor temporal y volver a abrirla en modo avión. Comprobar que permite consultar, modificar y recuperar el plan tras otro reinicio.

La sincronización entre instalaciones queda fuera de esta decisión. La exportación e importación del ADR 0001 siguen siendo necesarias para trasladar los datos.
