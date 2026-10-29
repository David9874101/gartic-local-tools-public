# GLT 4.6.10 - corrección dirigida del historial nativo

## Evidencia del diagnóstico 29
- nativeHistory.undoRequested: 13
- nativeHistory.undoWritten: 0
- nativeHistory.redoRequested: 0
- Tool 8 written: 27
- Paquetes GLT confirmados como escritos en socket: 234
- La captura del álbum muestra trazos previamente deshechos.

## Causa confirmada en el código
- `rememberPacket` agrupaba cada pincelada bajo `s:<sourceStrokeId>`.
- `nativeHistory` buscaba únicamente `a:<actionId>` si recibía ambos IDs.
- `GLTDocument.historyEvent()` proporciona ambos para las pinceladas. Por ello, la búsqueda devolvía undefined y no se generaban `d:2`.

## Corrección
- Selección por grupo realmente existente: primero `a:<actionId>` para lazos/cubetas y, si falta, `s:<sourceStrokeId>` para pinceladas.
- Contador `nativeHistory.missingGroups` para operaciones solicitadas cuyo grupo no esté registrado.
- Se conserva el formato de deshacer `d:2`, rehacer `d:1`, los paquetes de relleno Tool 8 y el emisor en vivo.

## Validación local
- Script `tests/test_native_history.cjs`: simula WebSocket nativo, pincelada de ID 7 asociada a acción 1, undo y redo; confirma 1 paquete de reversión con d:2 y 1 con d:1.
- `node --check` y validación de ZIP.

## Advertencias
- La escritura WebSocket NO demuestra que Gartic acepte o aplique el comando.
- Las operaciones canceladas antes del envío no tienen un paquete que deshacer: el contador missingGroups puede crecer en esos casos.
- No probamos aceptación de Undo con varios paquetes Tool 8 por una acción dentro del servidor real.
- Todavía debe comprobarse el Ctrl+Z/Ctrl+Y en el álbum real.
