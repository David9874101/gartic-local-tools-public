# Gartic Local Tools 4.6.9 — Prueba experimental de historial nativo

## Fuente
Se contrastó el GPMod_main_v10.6.8.js recuperado. `GPProxy_.undo(id, flag)` llama a `tool(2,id,flag)` (v escalar); `redo(stroke,flag)` llama a `tool(1,stroke,flag)` (v arreglo). GPMod conserva el historial del pintor local y despacha `stroke_undo` / `stroke_redo`.

## Implementación
- Deshacer por ID nativo con paquete de evento `42[2,7,{t,d:2,v:id}]`, sin falsificar una operación de pintura blanca.
- Rehacer con `d:1` y el arreglo original completo de cada Tool 1/8, mismo identificador.
- Agrupar varios IDs Tool 8 bajo el `actionId` del laboratorio y recorrer en orden inverso al deshacer.
- Deshacer primero cancela paquetes pendientes; la operación remota se encola después de esas transmisiones.
- En trazos Tool 1, la progresión `d:3` se consolida en una operación para deshacer y el arreglo final se usa para rehacer.
- Restringir a los IDs emitidos por GLT; nunca hacer undo sobre trazos nativos ajenos.

## Pruebas
- `node tests/regression.js` y `node tests/live-proxy-regression.js`
- `node tests/native-history-regression.cjs`: WebSocket local simulado, Tool8 undo/redo y trazo con progreso.
- Sintaxis JS completa e integridad ZIP.

## Límites
- No se ha comprobado la aceptación por el servidor. La escritura WebSocket no es acuse de recepción del juego.
- El formato extraído de GPMod es una referencia histórica de v10.6.8; puede no coincidir con la versión actual del servidor.
- Borrar/limpiar por `clear` no se sincroniza en vivo; cambio de turno invalida los IDs.
- Si Gartic ignora `d:2`, reaparecerá divergencia; revisar álbum y nuevos diagnósticos.
- Si se edita un trazo mientras un undo/redo está en vuelo, la cola local impone el orden, pero no demuestra que el servidor lo aplique igual.
