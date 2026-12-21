# Infraestructura

Los adaptadores implementarán las interfaces que consume [core](../core/). Cada [host](../hosts/) importará únicamente las implementaciones necesarias para su entorno.

## Persistencia

- [SQLite](persistence/sqlite/) abrirá la base de datos en la ruta suministrada por el host local o cloud.
- [D1](persistence/d1/) recibirá la conexión del Worker de Sites.
- [IndexedDB](persistence/indexeddb/) gestionará los datos y las actualizaciones de esquema en el navegador.

El esquema de Drizzle y las migraciones SQL compatibles con SQLite y D1 se compartirán en `persistence/`. Cada adaptador deberá verificar las migraciones y las escrituras atómicas en su motor.

## Identidad

El adaptador [local](authentication/local/) representa a un propietario del dispositivo. El de [OIDC](authentication/oidc/) valida el token del servidor propio y el de [Sites](authentication/sites/) utiliza la identidad autenticada por la plataforma. Los casos de uso recibirán un identificador interno de usuario.
