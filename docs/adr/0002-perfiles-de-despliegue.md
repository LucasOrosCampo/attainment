# ADR 0002 · Tres perfiles de despliegue de Attainment Web

**Fecha** 20 de diciembre de 2026

**Estado** Base de API validada localmente. Despliegues reales pendientes.

**Alcance** Amplía los entornos del [ADR 0001](0001-attainment-web-stack.md).

El [ADR 0003](0003-composicion-por-perfil.md) amplía esta decisión con la composición por perfil y la ejecución autónoma en el navegador.

## Contexto

Una persona debe poder ejecutar Attainment en su ordenador y conservar sus materiales y progreso. El mantenedor también quiere ofrecer una instancia compartida en infraestructura propia y poder publicar en ChatGPT Sites. Los tres perfiles se distribuyen desde la misma base de código abierta.

## Decisión

Mantener el monolito modular de TypeScript. La instalación elige un punto de entrada en el arranque. Los tres componen la misma API de Hono y las mismas reglas de estudio. La futura interfaz React consumirá rutas relativas bajo `/api`. Cada instalación tendrá sus propios datos.

| Perfil | Entrada | Identidad | Datos | Adjuntos previstos |
| --- | --- | --- | --- | --- |
| Local personal | Node.js en 127.0.0.1 | Un propietario del equipo | SQLite en el perfil del usuario | Directorio local |
| Nube del mantenedor | Node.js detrás de HTTPS | Token de acceso del proveedor configurado | SQLite en volumen persistente para una instancia | Volumen persistente |
| ChatGPT Sites | Cloudflare Worker | Identidad autenticada por Sites | D1 | R2 |

Las dos entradas Node.js comparten la apertura del archivo y las migraciones. Cada proceso arranca con su propio mecanismo de identificación. Ante una configuración cloud incompleta el proceso debe detenerse. Sites solo acepta la identidad proporcionada por su plataforma. El perfil local funciona sin cuenta externa.

## Propiedad y portabilidad

El servidor asocia el proveedor y el identificador externo a un usuario interno. Cada categoría pertenece a ese usuario. Las nuevas operaciones de unidades, materiales, planes, exámenes y progreso deberán comprobar la propiedad también al acceder por identificador y al descargar adjuntos. El cliente no elige al propietario.

El perfil local debe permitir consultar el material sin depender de un servidor del mantenedor. Las futuras funciones de IA deberán indicar qué datos saldrán del equipo y requerir que el usuario habilite el proveedor externo antes del envío.

Se mantiene la exportación prevista en el ADR 0001. Al importar en otra instalación, vincular los registros al propietario autenticado de destino, conservar las relaciones y restaurar los adjuntos. Excluir credenciales e identidades externas del paquete. En Sites el identificador del visitante depende del sitio.

## Validación

La primera comprobación de infraestructura crea y lista categorías. Verificar persistencia al reiniciar, rechazo de peticiones anónimas en los perfiles compartidos y aislamiento entre propietarios incluso cuando usan el mismo nombre de categoría. Las pruebas locales usan claves de prueba y D1 simulado.

Antes de publicar, probar el proveedor de identidad real en la nube y la autenticación y las migraciones en Sites. El flujo de planificación del ADR 0001 sigue siendo la primera prueba funcional completa y debe funcionar en los tres perfiles. Si se requieren varias réplicas en la nube, revisar el almacenamiento y las operaciones atómicas antes de escalar.

[Instrucciones para ejecutar la API](../../README.md#instalar-y-probar)
