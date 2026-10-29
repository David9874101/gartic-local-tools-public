# v4.0.51 — Preparación segura del proxy

- Se elimina el falso bootstrap blanco que asumía `t=0` y marcaba como calibrada una conexión sin confirmación.
- «Preparar proxy» queda pendiente hasta observar un evento nativo real con turno y prefijo.
- Al observarlo, el proxy se activa automáticamente sin necesidad de volver a pulsar el botón.
- Limitación conocida: todavía requiere que Gartic emita al menos un evento real de herramienta; no elimina la primera interacción con el juego.
- No altera ni tapa el lienzo con una operación global blanca.
