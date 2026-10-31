# v4.0.7 — TourBox y ancla Windows Ink

- Mantiene independientes las posiciones de ratón y lápiz en Core.
- Cuando la rueda física llega al área de dibujo y Windows Ink está activo sobre ese área, reenvía el evento al punto registrado del lápiz.
- No cambia la ubicación del cursor del sistema. No afecta el zoom del visor de referencias.
- Si el motor de Gartic rechaza eventos sintéticos (isTrusted=false), no podrá corregirse el zoom nativo únicamente con un puente de eventos: haría falta integrarse al controlador de zoom del juego.
- El lápiz debe haberse detectado sobre el lienzo en los últimos ocho segundos.
