# Etapa 3 — GLTCompositor v4.1.2

Se añade `Modulos/Lienzo/compositor.js` como módulo independiente antes de GLTDocument. Calcula mezcla alpha-over en RGB, estadísticas acotadas de cambios de píxeles y error medio frente a una composición esperada. GLTDocument adjunta `pixels.compositor` y `pixels.blendAudit` a acciones. No modifica los píxeles del lienzo, herramientas, zoom ni WebSocket.

**Alcance:** observador matemático inicial; no es todavía un motor compositor autoritativo ni un simulador del renderizador remoto. En contornos suavizados, la cobertura real causa diferencias respecto a la mezcla uniforme. No deben tomarse los errores como rechazo del protocolo. El cambio de la fuente de verdad se reserva para una etapa posterior.
