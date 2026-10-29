# v4.0.50 — activación blanca inicial experimental

- Si el usuario activa el proxy antes de dibujar en el laboratorio, se intenta un único `Tool 8` blanco a pantalla completa para establecer el formato del socket, sin trazo visible.
- Esta operación utiliza la estructura confirmada por Auto Draw, pero presupone el turno `t=0` observado en las partidas previas. **No está garantizada en todos los modos o partidas**.
- Protecciones: solo un socket conectado; no se repite en el mismo socket; si ya existió un trazo local y falta calibración se rechaza para impedir borrar arte.
- Con un mensaje nativo previo conserva el procedimiento original y no blanquea el lienzo.
- `protocol.bootstrap` expone intentos, envíos y fallos de activación.
- No cambia el lápiz, los rellenos o las máscaras.

Prueba: abrir una nueva ronda en blanco, abrir laboratorio SIN dibujar, pulsar activar proxy. Si falla, dibujar en Gartic como antes y volver a activar. No activar el blanqueo al reanudar dibujos.
