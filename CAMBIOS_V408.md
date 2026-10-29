# v4.0.8 — Primer ensayo modular del lienzo

- `Modulos/Lienzo/pointer.js`: consulta las posiciones de punteros del Core.
- `Modulos/Lienzo/zoomer.js`: interfaz no invasiva de coordenadas; conserva zoom nativo.
- `Modulos/Lienzo/tools.js`: ejecuta herramientas y grosores **nativos** de Gartic.
- `canvas-shortcuts.js`: conserva editor de atajos y delega la ejecución a `tools.js`.
- `core.js`: retirado el reenvío de WheelEvent sintético que fallaba con TourBox.
- Sin modo inmersivo, transformaciones CSS adicionales, motor de dibujo alternativo ni conexiones externas.

## Limitaciones

Esta versión establece separación y permite probar de forma aislada la ejecución, pero no incorpora todavía los grosores intermedios ni adapta el zoom nativo del juego a la punta del lápiz. Algunas herramientas podrían no detectarse si cambia el DOM de Gartic.
