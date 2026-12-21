# API HTTP

Los perfiles [local, cloud y Sites](../hosts/) montarán las mismas rutas de Hono bajo `/api`. Cada controlador validará la entrada con los [contratos](../contracts/), obtendrá la identidad del contexto de la petición, invocará un [caso de uso](../core/) y traducirá el resultado a una respuesta HTTP.

El host proporcionará las dependencias al crear la API. Así las rutas podrán ejecutarse en Node.js y en un Worker sin tener que elegir el proveedor de identidad, abrir la base de datos ni iniciar un servidor.
