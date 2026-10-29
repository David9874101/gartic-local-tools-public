# v4.0.34 — Lazo con operación FILL

- Se eliminó por completo el relleno a rayas y las pinceladas horizontales del lazo.
- Ahora convierte el contorno a rectángulos de relleno y prepara un único mensaje FILL (`tool=8`, datos por grupos de cinco valores) basado en el código de GPMod.
- La codificación exacta debe probarse en una partida; un envío WebSocket no garantiza aceptación.
- Se mantiene el proxy DrawBot para las herramientas que ya funcionaban.
- No se alteran Windows Ink, laboratorio, ni zoom.
