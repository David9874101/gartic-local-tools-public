# GLT v4.1 — Etapas 1 y 2 (cimientos)

Base: v4.0.51. Motor WebSocket, Windows Ink, colores, cubeta, lazo y zoom preservados byte a byte (ver `BASELINE_SHA256_V4051.json`).

## Implementado
- `Modulos/Lienzo/document.js`: libro lógico pasivo e independiente de la capa de píxeles.
- Registra y agrupa los eventos `stroke:start/move/end`, lazos, cubetas y limpieza.
- Mantiene cursor de historial y rama nueva después de deshacer.
- Captura errores de secuencia y eventos incompletos.
- `GLTCanvasProxy.getDocumentStatus()` expone estado local.
- `GLTCanvasProxy.exportDocument()` exporta el documento lógico.
- El diagnóstico existente agrega `diagnostics.document`.

## Limitaciones conscientes
- **No cambia** deshacer/rehacer remoto: el álbum aún puede conservar operaciones deshechas.
- El libro lógico es observador, **no** fuente de verdad del render; su adopción será una migración posterior.
- Un paso de historial pixelado no tiene aún una relación de 1:1 validada con paquetes WebSocket.
- El contador lógico no pretende validar lo que aceptó el servidor.
- Se conserva la activación nativa requerida por el proxy actual.

## Siguientes etapas
1. Vincular deltas de píxeles y acciones documentales con IDs persistentes.
2. Renderizador offline de acciones con semántica consistente de opacidad.
3. Comparación determinista de documento, encoder y salida rasterizada.
4. Sincronizador reversible validado contra el protocolo real.

## Prueba recomendada
Verificar carga de extensión, escribir un trazo, deshacer y rehacer. Exportar diagnóstico y revisar `diagnostics.document`. No se requieren pruebas de Tool 8 para esta etapa.
