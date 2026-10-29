# Etapa 5 — v4.3.0, sincronización segura (fase observación)

- Asocia paquetes Tool 1/Tool 8 encolados y enviados con acciones GLTDocument.
- Detecta divergencia local/remota después de undo/redo.
- No envía comandos de deshacer no documentados: no sería seguro y no garantiza borrar lo que se ve en el álbum.
- `socket-written` significa escrito en WebSocket; NO aceptación de servidor.
- Siguiente: capturar de forma acotada la semántica real del undo/redo nativo y crear una política de reconciliación.
