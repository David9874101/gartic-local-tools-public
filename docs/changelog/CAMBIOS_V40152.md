# v4.0.15.2 — Trazo uniforme con opacidad

- Corrige la acumulación de transparencia en cada evento de movimiento de lápiz/mouse. Cada trazo se dibuja en una capa temporal completamente opaca y se integra al lienzo con la opacidad seleccionada una sola vez cuando se levanta el puntero.
- La vista previa mantiene la transparencia elegida durante el trazo.
- Conserva lazo, relleno, zoom, rotación, atajos e historial. Cada trazo sigue siendo una sola operación de deshacer.
- No modifica el lienzo online de Gartic.
