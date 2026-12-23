# Attainment 0.1.0 para Windows 11

## Instalar

1. Descarga el archivo `.exe` para Windows x64 desde [GitHub Releases](https://github.com/LucasOrosCampo/attainment/releases) y ejecútalo con tu cuenta normal de Windows. El instalador incluye Node y las dependencias de PDF y OCR. La compilación de evaluación se distribuye sin firma Authenticode. Windows puede mostrar un aviso de editor desconocido.
2. Pulsa **Instalar** y luego **Terminar** con **Abrir Attainment** marcado. En próximas sesiones, busca **Attainment** en el menú Inicio. Mantén abierta la ventana de Attainment mientras usas el navegador. Si cierras la pestaña, puedes volver a **http://127.0.0.1:3000**.
3. En **Inicio**, pulsa **Configurar OpenAI**. En **Ajustes → OpenAI**, pega una clave de la plataforma OpenAI con saldo y pulsa **Guardar y usar OpenAI**. La clave queda cifrada para tu cuenta de Windows. La facturación de la API es independiente de la suscripción de ChatGPT.

## Recorrido de prueba

1. Abre **Biblioteca**, crea la categoría **Medicina** y la unidad **Anatomía cardiovascular**.
2. En la unidad, pulsa **Añadir PDF**. Usa **PDF de prueba.pdf**, que viene con la instalación en `%LOCALAPPDATA%\Programs\Attainment`. Contiene una página con texto y otra escaneada. El documento debería indicar **2 páginas** y **OCR · 1 página**. Abre el visor, pasa a la página 2 y vuelve a abrirlo para comprobar que recuerda la posición.
3. En **Tarjetas de memoria**, pulsa **Crear con IA**. Pon **Desde la página 1**, **Hasta la página 1**, **Cantidad 1**, autoriza el envío y pulsa **Generar tarjetas**. Revisa la pregunta, la respuesta y la cita antes de pulsar **Guardar tarjetas**.
4. Pulsa **Repasar ahora**, muestra la respuesta con **Espacio** y valórala con **3**. Prueba **Deshacer última valoración**. **Exportar a Anki** guarda un archivo tabulado con un GUID estable por nota.
5. En **Exámenes QCM**, pulsa **Nuevo examen**. Elige el mismo PDF y la página 1, indica **Cantidad 1**, autoriza el envío y genera el examen. Contesta la pregunta, pulsa **Corregir examen** y vuelve al **Historial de intentos** para revisar el resultado y la cita.
6. Cierra la ventana de Attainment y ábrela desde Inicio. Comprueba que siguen ahí el PDF, las tarjetas, el progreso de repaso y el resultado del examen. Desde **Ajustes → OpenAI** se puede sustituir o quitar la clave.

La biblioteca, el OCR y el repaso funcionan sin conexión. Solo la generación necesita internet y saldo de OpenAI. Attainment envía el texto de las páginas seleccionadas cuando autorizas la generación.

## Datos y copias

La aplicación se instala por usuario en `%LOCALAPPDATA%\Programs\Attainment`. Los datos se guardan aparte, en `%USERPROFILE%\.attainment-web`. Actualizar o desinstalar el programa conserva esa carpeta.

Para hacer una copia, espera a que acaben las importaciones y cierra Attainment. Pega `%USERPROFILE%\.attainment-web` en la barra del Explorador y copia la carpeta completa a otra ubicación. Puedes excluir `openai-key.dpapi`. Windows vincula esa clave a tu cuenta y puede ser necesario volver a introducirla al restaurar la copia en otro equipo.

Si OpenAI rechaza la clave, sustitúyela en Ajustes. Si indica saldo insuficiente, revisa la facturación de la API. Si Attainment dice que el puerto está ocupado, comprueba si ya tienes abierta su ventana.
