# GLT v4.6.6 — Primera ruta híbrida vectorial (experimental)

## Implementado
- `hybrid.js` toma acciones del documento **hasta el cursor actual** y reconstruye lazos como polígonos Canvas2D con alfa, trazos como rutas con grosor y borrados locales como blanco.
- Compara imagen reconstruida contra `GLTPainter.snapshot()` píxel a píxel, con umbrales estrictos.
- Calcula planes completos usando `GLTSnapshot.build/plan` para ambas rutas y elige vectorial **solo** si se valida y además requiere menos paquetes.
- Si hay cubeta, un historial incompleto, errores de representación, mayor coste o diferencias visuales, usa exclusivamente el snapshot ráster original; nunca emite un vector no comprobado.
- La vista previa informa `mode`, conteo de acciones y porcentaje de píxeles con diferencias.

## Simulaciones
- Chromium: dos polígonos superpuestos con transparencia -> diferencia 0 píxeles; historial incorrecto o cubeta -> fallback ráster.
- Registro real `(14)`: 16 acciones visibles reconstruidas; diferencia 0 píxeles en replay del caso, 1243 paquetes en ambas rutas. **No hubo reducción real de paquetes**; se seleccionó la ruta ráster. Este replay no equivale a Gartic y puede diferir del renderizado original en condiciones de stylus reales.

## Limitaciones
- Todavía no es un exportador Tool8 de polígonos nativos: Gartic acepta regiones rectangulares, no polígonos arbitrarios. El envío sigue empaquetándose en Tool8.
- La optimización efectiva de paquetes requiere segmentación por geometría de capas y/o compresión de componentes de color sin romper el resultado visible.
- Opera exclusivamente sobre acciones compatibles con la reconstrucción; las cubetas/operaciones no vectoriales fuerzan fallback.
- El resultado final en álbum y la aceptación de servidor requieren una partida real.
- El botón de envío mantiene la calibración inicial existente.
