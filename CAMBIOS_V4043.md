# Gartic Local Tools v4.0.43 — Lazo Tool 1 + Tool 8

- El lazo planifica primero un área conectada de rectángulos a resolución del canvas de Gartic.
- Si la región es inválida, cóncava con múltiples intervalos o no conectada, rechaza la operación entera sin enviar rayas fantasma.
- Un lazo válido envía contorno cerrado (Tool 1, `d:1` y `d:3`) y luego el relleno mediante Tool 8.
- Ambos usan el mismo hexadecimal RGB y la opacidad seleccionada.
- Respeta la cola existente de 135 ms.
- NO modifica el lápiz Windows Ink, el laboratorio, el zoom ni los trazos normales.
- Limitación: esquema de padres `Tool 8` y aceptación real del servidor todavía requieren validación. El contorno puede quedar dibujado si se rechaza el relleno remoto; no existe reversión automática.
