# v4.0.47 — Auditoría de Tool 8

La v4.0.46 generaba regiones pero el álbum sólo mostraba contornos. Esta actualización NO cambia la geometría ni promete arreglar el relleno.

`tool8Audit` ahora distingue packets programados, escritos localmente al WebSocket, cancelados y errores, con muestras de estructura (primeros 13 elementos). `Native.prototype.send()` no proporciona confirmación del servidor.

Prueba: instala una sola versión, dibuja directamente en Gartic para calibrar, dibuja un lazo pequeño en GLT, exporta diagnóstico del proxy **antes de cerrar el laboratorio o desactivar el proxy** y verifica luego el álbum. Los contadores seguirán disponibles tras desactivar.
