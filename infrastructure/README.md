# Infraestructura

Los [repositorios Drizzle](persistence/repositories.ts) implementan las interfaces de [core](../core/). Cada host importa los adaptadores por separado mediante las exportaciones de `@attainment/infrastructure`.

## Persistencia y migraciones

[SQLite](persistence/sqlite/) abre `attainment.db`, activa las claves foráneas y aplica las migraciones al arrancar. [D1](persistence/d1/) recibe el binding del Worker. Ambos usan el mismo esquema y las mismas consultas. Los índices únicos cubren proveedor y sujeto en usuarios, y propietario y nombre en categorías. Las inserciones usan esos índices para resolver conflictos concurrentes.

El [repositorio de unidades](persistence/units.ts) comprueba el propietario a través de la categoría. El índice por categoría y posición permite leer las unidades en orden. El mismo `UPDATE` compara la secuencia completa de identificadores en orden de posición con `expectedIds` y solo actualiza las posiciones si coinciden. La comparación funciona aunque queden huecos tras borrar unidades. La clave foránea impide borrar categorías con unidades.

En Node, las aperturas simultáneas del mismo archivo comparten la migración en curso dentro del proceso. Entre procesos, una transacción de escritura de SQLite reserva el archivo antes de consultar el historial de Drizzle y registra las migraciones junto con los cambios de esquema. El tiempo máximo de espera por un bloqueo de SQLite es de cinco segundos.

Cuando Drizzle reconstruye una tabla con referencias entrantes, SQLite necesita permitir su eliminación temporal. El migrador desactiva las claves foráneas en su conexión antes de abrir la transacción y ejecuta `PRAGMA foreign_key_check` antes de confirmar los cambios. Si hay referencias inválidas, revierte la migración y el historial. Las claves foráneas se reactivan al terminar, incluso si falla la migración.

Para cambiar el esquema, edita [schema/index.ts](persistence/schema/index.ts) y ejecuta `npm run db:generate` desde la raíz. Revisa el SQL y los metadatos de [migrations/](persistence/migrations/). Conserva los archivos anteriores. Ejecuta `npm test` con ambos motores antes de publicar. Para D1 prepara las migraciones con [build:sites](../deploy/).

El adaptador de [IndexedDB](persistence/indexeddb/) queda pendiente para el navegador.

## PDF y OCR

El [adaptador de Node](documents/local.ts) escribe cada original en `DATA_DIR/documents/<uuid>.pdf`. El nombre visible se guarda en SQLite junto con la posición de lectura y el texto por página. El repositorio reserva el identificador en SQLite antes de escribir el archivo y vuelve a comprobar el acceso al publicar el documento. Una clave foránea protege las unidades con documentos visibles, importaciones en curso o limpiezas pendientes.

El host registra la eliminación antes de borrar los bytes. Si falla, conserva el registro pendiente hasta que se pueda completar la operación. Al arrancar y cada minuto intenta limpiar eliminaciones pendientes, importaciones cuya reserva expiró y archivos PDF con nombre UUID que carecen de registro. La reserva dura 16 minutos para tolerar el límite de extracción. Así un segundo proceso puede abrir la misma biblioteca sin borrar los archivos de una importación activa.

La [extracción](documents/extract.ts) se ejecuta en un proceso separado. Tesseract se inicializa al necesitar OCR y lee los modelos `spa` y `eng` de npm. El modo automático evalúa cada página. Activa OCR si falta texto o si hay menos de 100 caracteres y una imagen. En este último caso conserva el resultado más largo. El modo forzado prefiere el resultado de OCR cuando hay texto reconocido. El original permanece intacto.

Cada host Node permite dos extracciones simultáneas. Los límites son 50 MiB, 500 páginas, 8 millones de caracteres y 15 minutos por documento. El visor utiliza los recursos de PDF.js que [se copian durante la compilación](../web/pdf-assets.mjs).

Local y Cloud con SQLite utilizan el disco del host. En Cloud se necesita un volumen persistente para toda la carpeta de datos. El [contrato de almacenamiento](../core/documents/application/index.ts) permite inyectar otro adaptador. El Worker de Sites necesita almacenamiento de objetos y un servicio de extracción para habilitar estas rutas.

## Identidad

El adaptador [local](authentication/local/) comprueba Host y Origin. [OIDC](authentication/oidc/) valida el JWT con las claves del emisor. [Sites](authentication/sites/) presupone una cabecera protegida por la plataforma. Los [hosts](../hosts/) seleccionan un único adaptador por perfil.
