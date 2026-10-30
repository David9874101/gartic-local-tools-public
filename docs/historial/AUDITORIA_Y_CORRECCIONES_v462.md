# GLT v4.6.2 — diagnóstico #22 y trazos (10)

## Confirmación
- Secuencia 335: cubeta negra `#171717`, opacidad 1, 378695/384000 píxeles (98.62%).
- Secuencia 336: undo local; ya escritos en WebSocket no pueden borrarse con el proxy actual.
- Diagnóstico: 13 Tool 8 escritos, 250 escrituras WebSocket, 18 undo, 35 divergencias.
- Capturas: lienzo local claro y álbum remoto oscuro. Correlación fuerte, no confirmación de aceptación de cada paquete individual.

## Cambios defensivos
1. Bloqueo local de la transmisión de cubetas >=80% del área 800x480, independiente de la presentación local.
2. Segundo bloqueo en MAIN al calcular las celdas Tool 8 (>=80% de 758x424).
3. Tiempo mínimo de 1400ms antes de enviar cada paquete de una cubeta para permitir que undo cancele un envío aún pendiente. **Esto puede ralentizar las cubetas multipartes**.
4. Telemetría `diagnostics().safety` y `status().rejectedGiantFills`.
5. No se modifica la codificación Tool 8 `d:1` ni el algoritmo de grosor mínimo.

## Limitaciones y decisiones
- No arregla Ctrl+Z para paquetes ya enviados: no hay comando nativo de undo validado.
- Un usuario que quiera rellenar intencionalmente casi todo el lienzo necesitará otra vía; bloqueo deliberado hasta existir reconciliación remota.
- No confirma aceptación de WebSocket por servidor; requiere una única validación real.
- No arregla todavía el `redo` de paquetes cancelados, las transparencias ni la fidelidad del emisor frente a GLTEncoder.
