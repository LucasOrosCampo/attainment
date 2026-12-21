# Dominio y aplicación

El código se organizará por capacidades de negocio. Los primeros módulos previstos son planificación (`planning/`) y evaluación (`assessment/`). Cada módulo tendrá dos capas.

- `domain/` contendrá entidades, objetos de valor y reglas de negocio.
- `application/` contendrá casos de uso, sus manejadores y las interfaces que necesiten para acceder a los datos.

Por ejemplo, al recalcular un calendario, el caso de uso recupera el plan mediante una interfaz de repositorio y el dominio calcula las sesiones. El [host](../hosts/) proporciona la implementación del repositorio. La regla de cálculo debe poder probarse sin React, Hono, Drizzle ni acceso al navegador.
