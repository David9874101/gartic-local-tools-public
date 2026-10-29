# v4.0.17 — Registro progresivo de trazos

- El lápiz y borrador generan `stroke:start` en pointerdown, `stroke:move` mientras se mueve el puntero, y `stroke:end` al levantarlo. Los puntos coalescidos conservan su orden.
- Cada evento contiene número de secuencia y tiempo relativo (`performance.now()`). Todos los eventos se exportan en `glt-strokes-v2`; no se exporta solo una imagen final.
- `stroke:cancel` identifica trazos cancelados. Lazo, relleno, limpiar y deshacer/rehacer siguen como operaciones separadas.
- El registro **sigue siendo local**. No hay conexión con el protocolo de Gartic ni verificación de una previsualización de partida. No se modifica el lienzo online.
