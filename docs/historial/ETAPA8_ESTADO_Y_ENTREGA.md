# GLT — Etapa 8: consolidación y candidato de integración v4.6.0

## Decisión de versión

Esta compilación **NO es v5.0 final**. Se entrega como candidato de integración v4.6.0 porque la comprobación en Gartic y tres funciones principales siguen incompletas.

## Base protegida

Base: v4.5.0, sin cambios en los archivos JavaScript del juego ni en las reglas de WebSocket. Se preserva el formato Tool 8 con rectángulos dentro de un único `d:1` que el usuario confirmó funcional con el lazo.

## Arquitectura actual

- GLTPainter: herramientas y estado del canvas local.
- GLTDocument: historial de operaciones, huellas de píxeles y auditoría de paquetes; observador, no es fuente de verdad del render.
- GLTCompositor: métricas aproximadas de mezcla y análisis de parches.
- GLTEncoder: estimador local de error geométrico; **no** optimiza todavía los paquetes.
- GLTComplexity: planificación de degradados y detección de superficies multicolor; **no** herramienta visual y **no** transmisión.
- GLTProxy y ws-protocol-main: envío, cola y auditoría. La calibración de turno todavía requiere detectar evento nativo.

## Matriz de entrega

| Función | Estado y límite |
|---|---|
| Lápiz Tool 1 | Confirmado funcional en pruebas anteriores del usuario |
| Lazo Tool 8 | Confirmado visible en álbum por el usuario (v4.0.48) |
| Cubeta Tool 8 | Emite paquetes; fidelidad respecto al laboratorio no está garantizada |
| Documento/historial | Seguimiento local funcional; no deshace remotamente |
| Composición | Observador aproximado, sin control del resultado transmitido |
| Codificación | Análisis IoU, no optimización activa |
| Gradientes | Planificación local de 2–128 tonos; no UI ni envío |
| Activación | Armado automático y cola temporal; sigue requiriendo evento nativo para calibrar |
| v5.0 | No apto para declaración de versión final todavía |

## Siguientes bloqueos, en orden

1. Sincronizar `undo`/`redo` con operaciones remotas de forma segura, o reconciliar acciones afectadas.
2. Hacer que el codificador produzca operaciones desde la composición **real** del documento, no solamente métricas.
3. Integrar gradientes desde UI hasta Tool 8 y medir diferencia contra álbum.
4. Capturar canal y turno sin trazo de calibración manual.
5. Validación integral de partida, resultado visual y álbum.

## Pruebas incluidas

`node tests/regression.js`: verifica metadatos, sintaxis e invariantes de los JS protegidos respecto a la base v4.5.0. **No** sustituye pruebas en Gartic.
