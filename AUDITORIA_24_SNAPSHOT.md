# GLT 4.6.4 — Envío del estado visible

## Evidencia diagnóstico 24
- 192 escrituras WebSocket, 26 undo locales, 47 divergencias remotas, 92 Tool8 programados, 85 escritos, 7 cancelados.
- La imagen del álbum conserva trazos que fueron deshechos localmente.

## Cambio
- Todas las acciones del pincel/lazo/cubeta/undo/redo quedan en el laboratorio; deja de haber streaming de operaciones.
- Botón `Enviar lienzo visible`: extrae la imagen actual (no historial), cuantiza a máximo 12 colores y genera regiones de píxeles finales como operaciones Tool8 opacas.
- Primero transmite un Tool8 blanco opaco de cobertura completa para ocultar rastros previos y luego pinta los colores visibles. No es una operación de borrado nativa.
- NO elimina operaciones previamente registradas en el servidor, solo intenta taparlas. Requiere calibración con evento nativo.
- La paleta reducida y cuantización 8 niveles por canal generan diferencias respecto al laboratorio, especialmente bordes suaves y degradados.
- El envío puede tardar: Tool8 usa pausa de 1.4 segundos por operación. No pulsar dos veces.
- No usar para imágenes de muchos colores hasta optimizar la codificación.
