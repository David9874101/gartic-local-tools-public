# v4.0.14 — Atajos de vista del laboratorio

- Atajos configurables en Core → Lienzo: girar 15° a izquierda/derecha (Q/R), mantener para desplazar (Espacio), restablecer vista (0).
- Los atajos de rotación y restablecimiento ejecutan el controlador GLTLabViewport directamente.
- El atajo de desplazamiento opera al mantener la combinación; al soltar la tecla, perder foco o terminar el gesto se libera la captura.
- Restablecer vista solo vuelve a zoom 100%, rotación 0°, desplazamiento (0,0): no borra el lienzo ni su historial.
- Sin cambios de zoom/inmersivo de Gartic: solo afecta al laboratorio local.
