# v4.0.11 — Atajos completos del laboratorio

- El laboratorio ahora ejecuta todos los atajos presentes en Core → Lienzo: lápiz, borrador, cuentagotas, relleno, deshacer, rehacer, aumentar, disminuir, grosores 1 a 5.
- Tamaños directos: **0.2, 2, 6, 14 y 300 px**, según petición. Rango ajustable 0.2–300 px; paso de 0.2 px.
- Cuentagotas obtiene color del píxel del lienzo local; relleno flood-fill de color sólido en la zona continua.
- Historial de 16 estados antes de cada trazo, relleno y limpieza. Deshacer/rehacer solo funcionan con cambios disponibles.
- El laboratorio sigue aislado: NO transmite trazos a Gartic Phone, no tiene zoom, rotación ni desplazamiento.
