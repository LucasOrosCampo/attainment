# Contratos de intercambio

Aquí se definirán los DTO y esquemas Zod que comparten la [interfaz](../web/) y la [API](../api/). El acceso directo desde el navegador podrá utilizar los mismos tipos de entrada y salida.

Por ejemplo, la solicitud para recalcular un calendario puede incluir la fecha del examen y las horas disponibles. El propietario se obtiene de la identidad del perfil. Las reglas que determinan si el plan es viable pertenecen al [dominio](../core/).
