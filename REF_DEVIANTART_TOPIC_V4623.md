# GLT v4.6.23 — DeviantArt Topic experimental

Se sustituyeron las rutas 404 `/browse/newest` y `/browse/popular` por `/browse/topic?topic=...`, verificada con HTTP 200 en la documentación interactiva de DeviantArt y por el usuario con `topic=anime`.

- El buscador ahora explora **temas**, no realiza búsqueda libre en todo DeviantArt. Términos no reconocidos pueden devolver pocos resultados o resultados poco pertinentes.
- El adaptador intenta cargar hasta 40 imágenes mediante un máximo de tres páginas y deduplica por `deviationid`.
- La respuesta admite `preview.src`, `thumbs[].src`, `content.src`, enlaces de autoría y `has_more`/`next_cursor`/`next_offset`.
- Se conserva el filtro conservador IA. Si el proveedor no clasifica una obra no se oculta por inferencia.
- No se modificaron archivos de Pinterest, Pixiv, Pixabay, Lienzo o Core; solo el adaptador DeviantArt y la versión del manifiesto.
- El OAuth válido se reutiliza sin una nueva autorización.

**SEGURIDAD:** el usuario compartió un access token OAuth en una conversación. Revocar/renovar la autorización por seguridad y no incluir ese token en archivos ni diagnósticos.

Pruebas locales sobre un WebSocket/HTTP simulado no sustituyen pruebas en Brave contra DeviantArt; aún deben verificarse la paginación y el filtrado reales.
