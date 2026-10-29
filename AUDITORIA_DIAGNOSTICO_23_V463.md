# GLT v4.6.3 — Diagnóstico 23 y corrección conservadora

## Evidencia
- 32 operaciones lasso, principalmente con opacidades 0.33, 0.58 y 0.25.
- Tool 8: 72 programados, 70 escritos y 2 cancelados; se registraron 25 advertencias de GLTEncoder (17 en GLTDocument).
- 159 escrituras WebSocket. Undo local: 16; reverseCount: 0. El álbum no reproduce necesariamente el historial local.
- Capturas: los rellenos aparecen, pero hay bordes oscuros acumulados y el resultado final de la esfera no coincide.

## Hallazgo en código
`connectedFill()` fabricaba **un contorno Tool 1 (d:1 y d:3)** además del relleno Tool 8 para **cada lazo**. Cada superposición añadía una línea oscura real que no existe en la capa final local. Ahora Tool 8 es el único emisor para el lazo.

## Otras limitaciones
- La opacidad de Tool 8 es discreta de 1 a 10; por ejemplo 0.25 pasa a 0.3, sin igualdad cromática completa garantizada.
- Los bordes son máscaras de 2 unidades nativas; las regiones finas pueden ampliarse o reducirse.
- El fondo blanco del lienzo original es solamente CSS; no modifica los píxeles internos ni el estado del servidor ni activa el WebSocket.
- No se resolvió la activación sin evento nativo: el diagnóstico 23 registra bootstrap sent=0. No se inventa turno/socket.
- El historial remoto todavía carece de undo real.

## Pruebas
`node --check`, `node tests/regression.js`, y verificación estática dirigida: el bloque del contorno ya no genera dos paquetes Tool 1 y el comando bootstrap sigue siendo seguro.
