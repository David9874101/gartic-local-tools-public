# v4.0.9 · Laboratorio de lienzo modular

- Se agregó `painter.js` para dibujar realmente sobre un canvas blanco aislado, con Pointer Events, captura por pointerId y eventos coalescentes.
- `proxy.js` es un límite de integración: **NO** envía ni sincroniza trazos a Gartic.
- `test-canvas.js` abre el laboratorio desde Core → Lienzo.
- Brocha/borrador, grosores 0.2–30 px y color funcionan solo en el laboratorio.
- Se conserva el lienzo original de Gartic, los módulos de referencia y todos los temas.
- **No hay zoom ni modo inmersivo.**
- Los grosores y trazos del laboratorio NO se reflejan en partidas. Para eso hace falta una integración verificada con protocolo nativo.
