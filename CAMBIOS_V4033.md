# v4.0.33 — Demo con un único proxy

- DrawBot-live queda como único protocolo de emisión habilitable.
- Se eliminan de la interfaz los modos A–D y las pruebas de copia visual/manual.
- `proxy.js` ya no simula PointerEvent/MouseEvent. Sólo registra y delega al adaptador del protocolo.
- Vista en vivo (120 ms) del canvas nativo en panel independiente, sin modificar píxeles del laboratorio ni enviar mensajes.
- Lazo: relleno mediante pinceladas más gruesas y superpuestas para reducir franjas. Puede desbordar los bordes; requiere prueba visual.
- El servidor no confirma paquetes, por lo que vista viva y reproducción siguen siendo comprobaciones necesarias.
