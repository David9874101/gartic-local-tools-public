# GLT v4.6.14 — aislamiento del lienzo original

- **Proxy apagado:** no se emiten eventos de dibujo ni comandos remotos undo/redo. La edición e historial del laboratorio siguen siendo locales.
- Los atajos de GLT no interceptan el lienzo original cuando el proxy está apagado.
- Se retira `native-observer.js` del manifest (interceptaba registros de eventos en MAIN).
- `native-dom.js` deja de observar el puntero original cuando el proxy está apagado. No modifica estilos ni píxeles.
- El apagado del módulo **Lienzo** desde Core desactiva automáticamente el proxy.
- Se mantiene el protocolo Tool 1 / Tool 8 y `d:1`/`d:2` sin cambios.

**Límite:** se conservan los scripts del protocolo en MAIN para detectar conexión y hacer posible reactivar GLT sin recargar; sus hooks pasivos siguen instalados. Si se quiere quitar *todo* el código inyectado, deshabilitar la extensión en Chrome y recargar la página. Los estilos que ya modificó otra versión requieren recarga.
