# Política de filtro NO IA — v4.6.17

La preferencia REF está activa por defecto y almacenada en `chrome.storage.local` con clave `gltRefHideAI`. El filtro excluye solo entradas declaradas como IA por metadatos expuestos al adaptador. Pixiv proporciona `aiType` en sus resultados AJAX, donde 2 señala una obra IA. En DeviantArt se filtra solo si la API presenta explícitamente `is_ai_generated=true`; en caso contrario no se oculta por intuición.

**Sin garantías de exclusión total**: Pinterest, RedNote y Pixabay no ofrecen actualmente un campo de exclusión utilizable por estos adaptadores; las imágenes se conservan y se registran como desconocidas. Nunca se inventan parámetros API. La preferencia es para búsquedas futuras, no borra imágenes ya cargadas.

No se alteraron los scripts del proxy, Lienzo, Core, Pinterest ni las conexiones de TourBox.
