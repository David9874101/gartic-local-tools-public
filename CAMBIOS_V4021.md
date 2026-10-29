# v4.0.21 — Atajos y preparación del lazo

- Ctrl+Z/Ctrl+Y quedan correctamente definidos con el modificador lógico Ctrl, compatible con ControlLeft y ControlRight.
- La configuración anterior de ControlLeft+KeyZ / ControlLeft+KeyY se normaliza automáticamente al cargar.
- Se añade conversión geométrica de lazo a contorno cerrado y selección de punto interior para cubeta (incluye formas cóncavas sencillas).
- El proxy NO declara conexión efectiva: la conversión de contorno + relleno permanece bloqueada si falta confirmar recepción real del motor nativo. El diagnóstico aportado mostraba cero eventos.
- Se exporta el rectángulo del canvas detectado para diagnosticar selección de destino.
