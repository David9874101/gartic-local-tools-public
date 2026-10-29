# GLT v4.6.21 — Favicons REF y diagnóstico del 404

- Fuente base: ZIP v4.6.20.
- Solo se modifican `manifest.json`, `content.js`, `Modulos/REF/source-icons.js` (nuevo) y `Modulos/REF/Buscadores/official-apis.js`.
- Favicons: Pinterest, Pixiv, RedNote, Pixabay y DeviantArt. Imágenes servidas por dominios oficiales; si no cargan reaparece el texto original. Incluye título y etiquetas accesibles.
- Para DeviantArt se mantiene el flujo OAuth de la v4.6.20; si la ruta no documentada `/browse/search` responde 404, la UI explica la indisponibilidad y no culpa al token.
- **No se ha resuelto todavía la búsqueda directa vía API oficial de DeviantArt.** No se inventó un endpoint.
- Sin cambios en Lienzo, Core, TourBox, Pinterest bridge, Pixiv bridge o Pixabay.
