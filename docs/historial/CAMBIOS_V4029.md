# v4.0.29 — Prueba visual v4.7 independiente

Añade un botón manual para copiar con `CanvasRenderingContext2D.drawImage` el canvas del laboratorio sobre un canvas visible de `.drawingContainer`.

- No simula eventos ni altera los mensajes de WebSocket.
- **No envía nada al servidor ni garantiza aparición en el álbum.**
- Requiere confirmación antes de copiar; puede cubrir visualmente lo que estaba en el canvas del juego.
- No modifica los pinceles, las coordenadas, el zoom, Windows Ink ni los cuatro modos del proxy.
- Si el dibujo aparece solo localmente, el siguiente problema a resolver sigue siendo la sincronización por protocolo.
