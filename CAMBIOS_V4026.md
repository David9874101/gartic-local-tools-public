# v4.0.26 — Protocolo experimental basado en GPMod 10.6.8

- Observa WebSocket en MAIN world al inicio de la página.
- Requiere que el usuario dibuje primero una línea directamente en Gartic, para detectar una operación `TOOL` y el turno actual.
- Codifica progresivamente brush/eraser como `[tipo, id, configuración, x, y, dx, dy...]` y envía mensajes al WebSocket observado manteniendo el sobre Socket.IO.
- Envío desactivado por defecto; botón existente activa el protocolo manualmente.
- **Limitación:** esta versión no confirma compatibilidad con la implementación actual de Gartic ni recepción del servidor. No cubre opacidad cero, lazo, relleno ni undo/redo. El formato se extrajo de GPMod histórico 10.6.8.
- No se crea modo inmersivo ni se modifica el lienzo del laboratorio.
