# v4.0.44 — Corrección experimental de secuencia Tool 8

El diagnóstico real capturó `d=1, v=[8,id,[color,opacity]]` (longitud 3). La v4.0.43 enviaba las regiones enteras con `d=1`; ahora manda `d=1` solo con encabezado y `d=3` con regiones. Conserva mismo hexadecimal, opacidad e ID.

Todavía no se ha capturado un `d=3` nativo Tool 8 completo. Por ello la compatibilidad real de este relleno permanece sin verificar; no se afirma que Gartic lo acepte. No se alteran Windows Ink, pincel ordinario, zoom ni módulos del Core.
