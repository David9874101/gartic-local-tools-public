# Gartic Local Tools 4.6.5

Entrega sobre v4.6.4. Historial local y envío explícito del lienzo visible.

## Instalar
1. Descomprime el ZIP. En chrome://extensions, activa modo desarrollador.
2. Desactiva la copia anterior y carga la carpeta gpmod_local_privado como extensión descomprimida.
3. Recarga Gartic Phone después de instalar, para que el observador se ejecute antes de abrir la conexión.
4. En una ronda de dibujo, realiza un punto nativo en Gartic. Sigue siendo necesario para identificar conexión y turno.
5. Abre el laboratorio, dibuja y usa Deshacer/Rehacer normalmente.
6. Pulsa «Vista previa de envío». Revisa los colores y el tiempo estimado.
7. Pulsa «Enviar lienzo visible» y espera a que termine ANTES de finalizar la ronda. No dibujes en el lienzo nativo durante la transmisión.

Si deshaces o editas después de enviar, vuelve a enviar la imagen visible para actualizar Gartic. No se transmite el historial local. El nuevo envío cubre el anterior mediante una superficie opaca; no borra el historial almacenado por Gartic.

## Corregido
- Validación completa antes de encolar cualquier paquete: una imagen rechazada no envía primero un fondo blanco.
- El envío completo acepta fondos y rellenos grandes; no utiliza el bloqueo de cubetas del 80% del antiguo emisor.
- Codificador compartido entre vista previa, pruebas y emisor: mismas máscaras, geometría y referencias de rectángulos.
- Reconstrucción de colores ya compuestos; las transparencias no se vuelven a acumular como operaciones independientes.
- Paleta adaptativa de hasta 128 colores; límite de 2048 paquetes. Si la reducción excede el umbral de error, se rechaza antes de enviar.
- Máscaras opacas acumulativas para agrupar tonos adyacentes. Las capas posteriores restauran el color final de cada celda.
- Muestreo de área que incluye filas delgadas, en lugar de saltarse filas al muestrear solo centros.
- Respuesta real de aceptación/rechazo, bloqueo de envíos simultáneos y progreso de escrituras.
- Fallos de transporte y cambios de turno cancelan el resto de la transmisión. Un envío parcial no se etiqueta como completo.
- Deshacer durante un gesto termina el gesto y lo deshace; goma totalmente opaca; movimiento conservado con eventos coalescidos vacíos; último segmento capturado al soltar.
- Aviso de cambios locales pendientes después del envío.

## Resultados y límites
Las pruebas son locales con Node, Canvas real (@napi-rs/canvas), los módulos de la extensión y un WebSocket simulado. No son pruebas del servidor o álbum real de Gartic.

Se reprodujeron 1261 eventos del registro «gartic-lab-trazos (12).json», incluidos 26 deshacer y 17 lazos. La reproducción usa los eventos disponibles; no sustituye una captura original ni reconstruye datos de entrada ausentes en el registro.

El dibujo de prueba de la esfera conserva 8 tonos, necesita 1138 paquetes y estima 154 segundos de envío. Su error de cuantización RMSE es 2.56/255 respecto de la imagen remuestreada. El degradado sintético conserva 128 colores, 184 paquetes, RMSE 0.56/255. La geometría final de la simulación coincide con todas las celdas codificadas; esto NO significa igualdad píxel a píxel con el lienzo original ni validación del renderizador de Gartic.

La resolución del protocolo modelado sigue siendo 758×424 celdas (rectángulos de 2×2 en coordenadas 1516×848). Bordes y detalles finos pueden cambiar al remuestrear. Las imágenes de tests/results son reproducciones locales, no capturas de Gartic.

Los paquetes se espacian 135 ms. Dibujos complejos pueden tardar varios minutos: revisa el tiempo de la ronda. Si no alcanza, no inicies el envío. No hay confirmación del servidor, solo de escrituras WebSocket. Si se interrumpe, puede quedar una imagen parcial hasta que repitas el envío completo.

La activación sin punto nativo y la eliminación del historial del servidor siguen pendientes. No se declara v5.0 ni compatibilidad final verificada con Gartic.

## Reproducir pruebas
Dependencias: Node.js y @napi-rs/canvas.

    node tests/regression.js
    node tests/history-thin-regression.js
    node tests/diagnostic22-regression.js
    node tests/snapshot-regression.js
    node tests/snapshot-regression.js "ruta/al/gartic-lab-trazos (12).json"

La prueba diagnostic22 ahora utiliza un caso sintético autocontenido de relleno total; no afirma reproducir exactamente los píxeles del archivo 22.

Prueba adicional de interfaz: node tests/browser-smoke.js, con Playwright y Chromium instalados. No se pudo ejecutar en el entorno de entrega porque no había un ejecutable de Chromium. Esta limitación no se oculta como una prueba aprobada.

Los resultados ejecutados están en tests/results. Los documentos de versiones anteriores son históricos; este archivo describe la entrega actual.
