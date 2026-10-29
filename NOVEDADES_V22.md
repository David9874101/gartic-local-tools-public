# v2.2 - Orden estable y originales Pixiv

- Una nueva búsqueda con el mismo texto conserva la posición e identidad de cada referencia; añade nuevas al final. Una búsqueda distinta inicia lista nueva.
- La vista principal y el tablero NO reemplazan automáticamente una imagen completa por la miniatura recortada cuando Pixiv deniega el detalle. La miniatura sigue en el selector para identificar la obra.
- Solo se usa `original` y en caso de fallo `regular` en las vistas principales. Si ambos fallan, se informa de la imposibilidad de obtener una imagen íntegra.
- Búsqueda asincrónica versionada: resultados tardíos no pisan búsquedas posteriores.
- No se modificó el límite de 8 MB del fallback; originales grandes podrían seguir sin mostrarse si el navegador también bloquea la carga directa.
