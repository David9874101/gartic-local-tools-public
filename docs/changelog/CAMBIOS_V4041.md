# v4.0.41 — Simulador visual previo al envío

Nuevo botón «Simular lazo · sin enviar». Simula la misma geometría scanline-brush del proxy v4.0.40 usando un canvas 1516×848, compara con el relleno geométrico original y muestra diferencias en el laboratorio, sin WebSocket. Azul: píxeles fuera del contorno; rojo: píxeles faltantes; gris: coincidencias. Muestra también recuento de líneas y paquetes estimados. Conserva íntegra la ruta de proxy DrawBot, Windows Ink y el historial. Sólo diagnostica el último lazo realizado.
