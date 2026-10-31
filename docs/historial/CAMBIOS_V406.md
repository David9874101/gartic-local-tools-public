# v4.0.6 — Dispositivos de puntero en el Core

- `GLTCore.pointer`: seguimiento central de mouse, Windows Ink (pen) y touch por superficie.
- Evita reutilizar las coordenadas guardadas en Referencias para el lienzo.
- El zoom del visor toma la posición real reciente del lápiz, descartando movimientos mouse fantasma.
- Cerrar Referencias cancela desplazamiento, limpia puntero del visor y su foco.
- No mueve el cursor del sistema operativo ni interviene en los eventos de dibujo de Gartic.
- IMPORTANTE: el zoom nativo de Gartic no se modifica en esta versión; si usa internamente el mouse físico como ancla, requerirá una integración específica con su código de zoom.
