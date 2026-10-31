# v2.0 — Tablero de referencias

- El visor inicia en modo tablero: todas las imágenes de la pestaña seleccionada se muestran simultáneamente.
- Cada tarjeta se puede mover desde su encabezado y redimensionar desde su esquina inferior derecha.
- Botón Individual/Tablero y Ajustar. Zoom del tablero mediante Ctrl + rueda o botones superiores.
- Imágenes y miniaturas con `object-fit: contain` y altura automática para evitar recortes por CSS.
- Para Pixiv se solicita `full` cuando está disponible; depende de que el servidor entregue realmente esa resolución.
- El tablero mantiene su distribución durante la sesión; no guarda posiciones tras recargar.
- No se ha probado visualmente dentro de Brave; sí se valida sintaxis.
