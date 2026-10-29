# DeviantArt v4.6.22: prueba de endpoints comunitarios

- Rutas candidatas: `/api/v1/oauth2/browse/newest?q=...` y `/browse/popular?q=...`.
- Nuevo flujo en `Modulos/REF/Buscadores/official-apis.js`: newest primero, popular solo si 404/410; no modifica OAuth.
- Si la consulta devuelve 200, se conservan exactamente sus resultados, sin combinar resultados de varias rutas ni inventar coincidencias.
- Si ambas rutas fallan, devuelve diagnóstico con códigos HTTP sin exponer tokens.
- Importante: HTTP 200 no garantiza que DeviantArt use `q` para filtrar realmente; confirmar visualmente.
- Las rutas son referencias de bibliotecas de terceros y **no han sido verificadas en vivo** con credenciales de usuario.
- Archivos de Pinterest/Pixiv/Lienzo/Core sin modificación (excepto declaración de versión en manifest).
