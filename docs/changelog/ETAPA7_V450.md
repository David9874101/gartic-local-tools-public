# Etapa 7 — v4.5.0 (implementación parcial segura)

- Al abrir el laboratorio se prepara automáticamente la transmisión.
- Antes de observar una operación nativa se almacenan hasta 12.000 eventos de dibujo locales.
- Cuando Gartic envía una operación nativa válida se activa el proxy y se vuelcan los eventos pendientes en orden.
- Si ocurre undo/redo/clear durante la espera, se invalida el búfer (no se reproducen dibujos deshechos); se contabilizan descartes.
- No se envía una máscara blanca ni se asume t=0.
- Limitación: no obtiene por sí mismo el turno mediante el estado interno del juego; sigue requiriendo una emisión nativa auténtica para poder transmitir. No se debe presentar como solución completa del arranque sin punto.
- El historial remoto sigue sin deshacer realmente.
- Se preservan ws-protocol-main.js, painter.js y los motores Tool 1/8 originales.
