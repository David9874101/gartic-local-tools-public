# v2.1: Corrección de ilustraciones completas Pixiv

La versión 2.0 asignaba miniaturas recortadas tanto a `preview` como a `full`.

La v2.1 consulta `https://www.pixiv.net/ajax/illust/{id}/pages?lang=es` desde la pestaña con sesión activa y selecciona `urls.original`, `urls.regular` y finalmente la miniatura. Las 36 primeras obras se enriquecen en paralelo con hasta seis solicitudes concurrentes. Se conserva el tablero PureRef.

Si falla la descarga del original, la extensión prueba la resolución regular y después la miniatura. No se extraen cookies ni tokens. Los originales muy grandes pueden exceder el límite de 8 MB de la descarga alternativa; se intenta carga directa primero.

Para probar: en Brave desactivar v2.0, cargar v2.1 y recargar las páginas de Pixiv y Gartic. Tras buscar, observar el contador de originales recuperados en el mensaje de estado.
