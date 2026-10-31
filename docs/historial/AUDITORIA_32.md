# Auditoría diagnóstico #32 — GLT 4.6.12

- 9 acciones deshechas y rehechas; 47 paquetes Tool 8 enviados para cada dirección.
- GLTDocument informó cero divergencias locales, pero en el álbum faltaron figuras: esto evidencia que escritura por WebSocket no es aceptación del servidor.
- Falla confirmada por inspección: Tool 1 rehacía el último paquete d:3 como d:1, perdiendo la pincelada original.
- Corrección: guardar y reconstruir d:1 inicial y todos los d:3 de cada pincelada.
- Los comandos d:2 y las cargas Tool 8 no cambiaron. Se espaciaron operaciones del historial >=35 ms.
- No se confirma que espaciar 35 ms resuelva la pérdida de Tool 8 en Gartic; requiere prueba real.
