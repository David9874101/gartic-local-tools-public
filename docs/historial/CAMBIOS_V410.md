# v4.0.10 — Atajos conectados al laboratorio de dibujo

- El editor existente Core → Lienzo es el único sitio donde se asignan atajos.
- Cuando el laboratorio está abierto, los atajos Lápiz, Borrador, Aumentar/Disminuir grosor y Grosores 1–5 invocan directamente GLTCanvasLab.execute() y GLTPainter.
- Tamaños prefijados: 0.2, 2, 6, 14 y 30 px; los ajustes [ y ] son de 0.2 px.
- No hay implementación de cuentagotas, relleno ni historial de deshacer en el laboratorio: las combinaciones asignadas a dichas funciones no modifican trazos.
- Se mantiene el comportamiento anterior de acciones nativas cuando el laboratorio está cerrado.
- Sin zoom, rotación, desplazamiento ni envío de trazos a Gartic Phone.
