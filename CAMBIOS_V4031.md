# v4.0.31 — Ensayo inspirado en Gartic Phone Auto Draw

Modo E (primero en selector) implementa:
- captura de prefijo y turno desde una operación nativa de dibujo;
- ID de trazo >=100000, independiente del contador del juego;
- coordenadas normalizadas del laboratorio 800x480 al canvas de 1516x848 del cliente observado;
- emisión de inicio `d:1`, progresos `d:3` a intervalos de ~135 ms y cierre `d:3`, usando desplazamientos relativos;
- cola regulada a 135 ms por paquete, cancelada en cambio de turno o cierre de conexión;
- contadores diferenciados queued / confirmedSocketWrites / sent.

La emisión se limita a los trazos creados mientras el proxy esté activado.
Esto **no demuestra que Gartic acepte o renderice** los mensajes; comprobarlo con una línea y en el álbum.
No se incorpora el bot externo, su interfaz, ni copia masiva de imágenes.
