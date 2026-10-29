# v4.0.35 — Diagnóstico de relleno nativo

- Captura metadatos y una muestra acotada de los mensajes salientes de Gartic cuya herramienta es 8.
- El diagnóstico del proxy añade `nativeFillCapture` para comparar estructura real de cubeta.
- Desactiva deliberadamente el envío FILL supuesto de v4.0.34, evitando mensajes no validados y sin restaurar rayas.
- Mantiene la transmisión DrawBot de lápiz y borrador sin modificaciones.

## Prueba
1. Entrar a una ronda de dibujo y dibujar un círculo cerrado con el lápiz original de Gartic.
2. Elegir la cubeta original de Gartic y rellenar el círculo.
3. Exportar `glt-diagnostico-proxy.json` desde el laboratorio.
4. Comprobar `protocol.nativeFillCapture` (no debería estar vacío si se capturó la cubeta).
