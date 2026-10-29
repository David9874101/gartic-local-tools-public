# v1.8 — Pixiv

Abre Brave/Chrome, instala la carpeta como extensión sin comprimir, inicia sesión en https://www.pixiv.net/ si es necesario. En Gartic Phone abre Referencias → P (Pixiv), escribe tu búsqueda y pulsa Buscar. El servicio consulta /ajax/search/artworks/ dentro de una pestaña de Pixiv. El navegador mostrará una pestaña de Pixiv en segundo plano si no existe.

Las miniaturas llegan por mensajería interna; no se solicitan cookies ni se guardan tokens. Una regla local de Chrome establece el encabezado Referer de las imágenes de i.pximg.net solicitadas desde Gartic. Solo hay conexiones con Pixiv cuando haces una búsqueda y al ver sus imágenes. Si Pixiv bloquea la sesión o cambia su respuesta, el visor mostrará el error. Pixiv no está probado con sesión real en este entorno.
