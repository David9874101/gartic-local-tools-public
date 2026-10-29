# v4.0.49 — Cubeta conectada a Tool 8

- Se conserva la ruta de relleno de v4.0.48: Tool 8 d:1 con todos los rectángulos en un solo paquete.
- La cubeta local registra la máscara real de su flood fill, comprimida como segmentos horizontales por fila.
- El adaptador envía `fill` al protocolo principal, que convierte la máscara a cuadrícula nativa y la procesa con el mismo DFS que el lazo.
- A diferencia del lazo, la cubeta NO añade trazos de contorno Tool 1.
- Conserva hexadecimal y opacidad elegidos; no modifica el motor de lápiz, Windows Ink ni zoom.
- Experimentación pendiente: bordes de tolerancia y coincidencia de regiones con la imagen almacenada en el servidor.
