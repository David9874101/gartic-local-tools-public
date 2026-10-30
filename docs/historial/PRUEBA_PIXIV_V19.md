# v1.9 Pixiv — corrección de imágenes invisibles

- Se asigna `referrerPolicy` antes de `src` para evitar que Chrome inicie la petición prematuramente.
- Cuando una imagen de `i.pximg.net` falla, `background.js` solicita sus bytes, los verifica y los pasa temporalmente al visor como una URL `data:`.
- Se limita a imágenes JPG, PNG, WebP, GIF y AVIF de hasta 8 MB por imagen, con una caché en memoria (máximo 80 referencias).
- No se recopilan cookies ni tokens. No hay servidor externo de la extensión.
- La regla DNR fija el Referer de las peticiones a `i.pximg.net` (imágenes y solicitudes de la extensión). Este cambio es global para ese host mientras la extensión está activada.

## Probar

Instala como extensión descomprimida, recarga la extensión y Gartic Phone, entra en Pixiv y realiza una búsqueda. Comprueba que se vea la imagen principal y las miniaturas. Si sale `pximg HTTP 403` en el estado, Pixiv rechaza incluso las solicitudes alternativas; no significa que la búsqueda falle.
