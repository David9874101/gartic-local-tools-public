# GLT 4.6.11 — Correcciones de historial

Base: 4.6.10, con protocolo nativo d:1/d:2 conservado.

- Grupos vacíos: se identifican como `nativeHistory.emptyGroups`, sin contarlos como grupos perdidos cuando GLTDocument no conoce escrituras previas.
- Grupos genuinamente perdidos: `nativeHistory.missingGroups` permanece disponible si la acción tenía paquetes escritos y se perdió su asociación.
- Documento: rastrea por paquete el estado de transmisión y los comandos escritos de undo/redo.
- Diagnóstico `remoteDivergences`: calculado en tiempo real por divergencias de paquetes escritos versus acciones visibles, en lugar de contabilizar permanentemente cada Ctrl+Z anterior.
- `remoteHistoryAcks` significa eventos de escritura WebSocket **locales**: NO confirmaciones del servidor.
- Pruebas: tests/document-sync-regression.cjs, tests/native-history-regression.cjs, tests/regression.js.

Limitación: el álbum real y aceptación del servidor no pueden verificarse mediante estas pruebas. La activación sin trazo sigue pendiente.
