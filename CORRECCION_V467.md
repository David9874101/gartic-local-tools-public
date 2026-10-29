# GLT v4.6.7 — trazos normales

El error de la vista previa se originaba en snapshot.js: al reducir la paleta para mantener el máximo de 2048 paquetes, se rechazaba cualquier resultado con RMSE > 4, aunque el usuario pudiera aceptar la aproximación viendo la vista previa.

Correcciones:
- Mantener la planificación de máximo 2048 paquetes y el formato Tool 8 probado.
- Cuando la cuantización supere RMSE 4, no bloquear automáticamente el envío: avisar del error en la vista previa y exigir confirmación explícita al enviar.
- Mantener el historial solo en laboratorio y enviar el estado visible.
- Añadir prueba de pinceladas antialias `tests/brush-export-regression.js`.

Limitaciones: la reducción cromática no está eliminada; si una figura excede 2048 paquetes incluso con la paleta mínima, el envío seguirá bloqueado. Tampoco se ha validado aquí una partida real ni se han resuelto las dependencias de calibración manual.
