# Etapa 6 — Gradientes y complejidad (primera entrega)

- Se incorpora `GLTComplexity.gradient({width,height,from,to,steps,direction})`, un planificador independiente para gradientes horizontal/vertical/radial de 2–128 tonos. Devuelve grupos `{color,runs}` sin enviarlos ni modificar el canvas.
- `GLTComplexity.inspect(change)` audita parches de GLTPainter: diversidad tonal, candidatos a gradiente y diferencias de alto contraste. Metadatos en GLTDocument.
- No hay interfaz para dibujar gradientes ni adaptación automática del protocolo; esta es infraestructura previa para conservar fidelidad.
- No se modifica `ws-protocol-main.js` ni la transmisión Tool 8. No se inventa soporte de gradientes remoto.
- La fase 5 de undo remoto continúa pendiente.
