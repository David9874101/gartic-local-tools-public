# v4.0.39 – Rollback del relleno y corrección de recursión

- Recupera el relleno por líneas independientes como alternativa temporal. No usa `Tool 8`, ni árbol de rectángulos.
- Cada línea tiene su propio ID y transmite inicio + final, sin unir islas ni añadir contorno extra.
- Trazos con grosor 12 y separación de 8 píxeles en el espacio de Gartic; es un tramado visible y puede dejar irregularidades en los bordes.
- Limita el lote a 250 líneas, sin enviar rellenos parciales cuando excede el límite.
- Corrige recursión de estados: `protocol-adapter.status()` ya no vuelve a emitir una consulta de forma síncrona al responder eventos de estado.
- Conserva GLTPainter, Windows Ink, zoom e historial.
- No garantiza correspondencia exacta de color ni reproducción final.
