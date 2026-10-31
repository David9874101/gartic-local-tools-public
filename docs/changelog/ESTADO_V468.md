# v4.6.8 — Vista previa: transmisión en vivo

- Restablece el envío de trazos Tool 1, lazos y cubetas Tool 8 mientras se dibuja, tras calibración nativa.
- Se conserva la protección contra rellenos accidentales gigantes y el contorno duplicado del lazo sigue eliminado.
- Ctrl+Z local cancela los paquetes *todavía en cola*, usando el ID de acción o trazo. **No deshace** paquetes ya transmitidos o aceptados por Gartic.
- Ctrl+Y mantiene el historial local; **no reenvía** automáticamente para evitar duplicados. Falta sincronización remota real con observación del protocolo de undo del juego o un corrector de regiones.
- El botón de reenvío de lienzo completo queda sólo como contingencia lenta; no es necesario para el dibujo en vivo.
- Calibración nativa inicial continúa siendo necesaria.
- Verificado: sintaxis y regresión básica, historial de bifurcaciones, pruebas simuladas de proxy en vivo y estructura ZIP. No verificado en servidor de Gartic.
