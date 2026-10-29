# v4.0.38 — Primer planificador de relleno con árbol conectado

- Conserva todo el motor del laboratorio, Windows Ink, zoom y lápiz DrawBot de v4.0.37.
- Sustituye el código inactivo del lazo por un planificador de filas contiguas, con enlaces padre-hijo y recorrido DFS.
- Separa regiones no conectadas en paquetes independientes.
- **No permite enviar Tool 8 hasta que se haya registrado una cubetada original en la ronda**.
- Diagnóstico añadido: `protocol.connectedFill`.
- PENDIENTE: confirmar la interpretación del índice padre y la aceptación real del servidor; este es un experimento basado en la arquitectura documentada de Auto Draw, no una implementación validada.
- Por seguridad rechaza componentes mayores de 2400 rectángulos en lugar de inundar el WebSocket.
