# v4.6.13: Desactivación del proxy y fondo del canvas nativo

- Se elimina el MutationObserver que imponía el fondo blanco sobre el canvas nativo.
- `ensureWhiteNativeBackground()` ahora es un no-op compatible con las referencias existentes.
- Activar/desactivar el proxy no modifica ningún estilo ni píxel del canvas de Gartic.
- `setMirrorEnabled(false)` sigue desactivando el emisor WebSocket y vaciando la cola local.
- Los cambios del lienzo local y el historial remoto anterior no se revierten al desactivar.
- No se modificaron los paquetes de Tool 1, Tool 8, undo (`d:2`) ni redo (`d:1`).

**Nota:** si la versión anterior ya fijó blanco en línea en un canvas existente, recarga la página de Gartic al instalar esta versión para restablecer estilos. La corrección no restaura píxeles que el servidor ya haya cambiado antes.
