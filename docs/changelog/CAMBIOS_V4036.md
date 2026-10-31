# GLT v4.0.36 · Cubeta local tolerante

- Reemplaza la comparación exacta RGB por una tolerancia de 48 niveles por canal para cubrir variaciones de antialias.
- Calcula una máscara de región antes de escribir píxeles; evita que el relleno se extienda a causa de sus propios cambios de color.
- Conserva la opacidad elegida, el registro local y el historial como una sola operación.
- No cambia el codificador DrawBot ni activa el FILL WebSocket: la transmisión del relleno continúa pendiente de protocolo validado.
- Limitación: tolerancia fija de 48 puede dejar bordes en algunas combinaciones o cruzar límites de contraste bajo.
