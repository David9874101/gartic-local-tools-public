# Capas · Servicio de planificación multicapa en un documento oculto (`chrome.offscreen`)

Rama `exp/glt-capas-multicapa-integracion`, worktree `glt-capas-multicapa-wt`. Fecha: 2026-11-13. **Solo pruebas locales**: Gartic simulado en loopback, perfiles temporales, sin partidas reales y sin enviar nada al servidor de Gartic Phone. Continúa [CAPAS_COMPOSICION_INTEGRACION.md](CAPAS_COMPOSICION_INTEGRACION.md) (§13: causa raíz).

## 1. Qué cambia

El plan de publicación de la composición (borrador entre capas) ya **no se calcula en la página de Gartic**. Se calcula en un documento oculto de la propia extensión, donde las lecturas del lienzo son exactas también con Brave Shields activo. El usuario no tiene que tocar Shields ni opciones gráficas.

No cambian: el algoritmo del planificador (`repintado.mjs`, sin tocar), la sonda del ráster, el límite de 400 operaciones, la validación de fidelidad, el emisor, el publicador normal, `painter.js`, `turn-render.js`, Core, READY ni la estable. El ajuste «Repintado multicapa» sigue **desactivado por defecto**.

## 2. Arquitectura

```
Capas (content script, garticphone.com)          service worker                    documento oculto (extensión)
capas-lienzo.js                                  planificador-sw.js                planificador-oculto.html / .js
  instantánea normalizada ── gltCapasPlan ──▶  valida remitente, forma, tamaño
                                                un cálculo a la vez, cola        ── gltCapasOculto + testigo ──▶ valida de forma estricta
                                                crea / reutiliza / cierra                                       (núcleo) y recalcula la huella
                                                                                                                 sonda → planificador → sonda
  valida con SU instantánea  ◀── respuesta ──   comprueba solicitud y huella     ◀── plan, métricas y sondas ──
  (validarComposicion) y decide
```

| Pieza | Archivo | Papel |
|---|---|---|
| Solicitud y validación (puras) | `nucleo/composicion.mjs`: `solicitudDe`, `validarSolicitudPlan`, `huellaInstantanea` | Lo único que viaja es la instantánea normalizada (capas visibles, opacidad, operaciones con id 0, entradas cubiertas, turno y huella). El destino la valida y **recalcula la huella**. |
| Intermediario | `Modulos/Lienzo/capas/planificador-sw.js` (lo carga `background.js` con `importScripts`, aislado en un `try`) | Remitente, operación, identificador, tamaño, concurrencia, cancelación, límite de tiempo y ciclo de vida del documento. |
| Cálculo | `planificador-oculto.html` + `planificador-oculto.js` (cargan `turn-render.js`, `capas-nucleo.js` y `capas-repintado.js`) | Ejecuta el planificador validado con la sonda antes y después. Sin WebSocket, red ni almacenamiento. |
| Decisión | `capas-lienzo.js` | Pide, descarta lo antiguo, valida con `N.validarComposicion` y entrega el plan a la política. El envío sigue por el emisor existente. |
| Permiso | `manifest.json`: `offscreen` | `capas-repintado.js` deja de inyectarse en la página (solo lo usa el documento oculto). |

### Mensajes

- `gltCapasPlan` (content script → worker): `{op:'planificar', solicitud:<UUID>, snap}` o `{op:'cancelar', solicitud?}`.
- `gltCapasOculto` (worker → documento): `{testigo, op:'hola'|'planificar', solicitud, snap}`.
- Respuesta: `{ok:true, solicitud, huella, res, raster:{antes,despues}, ms}` o `{ok:false, solicitud, error, detalle}`.
- Errores: `entrada`, `sustituida`, `duplicada`, `cancelada`, `tiempo`, `ocupado`, `sin-offscreen`, `interno`; en Capas, además, `canal` (worker suspendido o mensaje sin respuesta).

### Seguridad del intercambio

- **Una web no puede pedir cálculos:** no hay `externally_connectable` y el documento no es un recurso accesible desde la web. Medido: en el mundo principal de la página, `chrome.runtime` no existe.
- **Worker:** exige `sender.id` de esta extensión, pestaña, marco principal y URL de `https://garticphone.com/`. Otro remitente no recibe respuesta.
- **Documento oculto:** solo atiende a un remitente de esta extensión **sin pestaña** (el worker) que presente el **testigo** aleatorio con el que el worker lo creó en esta vida. Un content script (siempre trae pestaña) no puede hablarle. Abierto en una pestaña, es inerte (sin testigo).
- **Entrada:** forma y límites en el worker (≤ 1,5 MB, ≤ 8 capas, ≤ 424 operaciones, ≤ 20 005 números por operación); en el documento, validación estricta con las reglas del núcleo: solo pinceles y borradores válidos del protocolo, id 0, ≤ 24 borradores, coordenadas acotadas, identificadores con forma fija, y **huella recalculada**. Una instantánea modificada se rechaza.
- **Salida:** Capas no confía en la respuesta. Exige la misma solicitud y la misma huella, y valida el plan con su propia instantánea (operaciones válidas, originales en orden, sondas, fidelidad).
- Nada de credenciales ni datos de sala: solo operaciones de dibujo.

### Concurrencia, cancelación y tiempos

- Un cálculo a la vez. Por pestaña solo cuenta la **última** solicitud: la anterior recibe `sustituida` y, si estaba en curso, se aborta. Cola de 4. Un identificador repetido se rechaza (`duplicada`).
- El planificador es síncrono: **abortar = cerrar el documento oculto**; se recrea en el siguiente uso.
- Límite de tiempo: 60 s en el worker y 75 s en Capas. Al superarlo, esa instantánea queda **bloqueada** con el motivo.
- Fallos transitorios (`canal`, `ocupado`, `interno`): hasta 3 intentos por instantánea, con espera creciente; después, bloqueada con el motivo.
- Capas cancela al desmontar, al cambiar de turno y al editar durante un cálculo.

### Ciclo de vida y suspensión del worker

- El documento se crea en el primer uso, se **reutiliza** y se cierra tras 20 s sin trabajo.
- Va ligado a un testigo de **esta vida** del worker. Si el worker se suspende y vuelve, el documento que quedara no tiene testigo válido: se cierra y se crea otro.
- Si el worker muere a mitad de cálculo, la solicitud falla (`canal`) sin plan; Capas reintenta.

### Sin resultados antiguos

Una respuesta solo se aplica si a la vez: es la de la solicitud vigente; el documento montado es el mismo; y la huella del proyecto **en ese momento** es la de la respuesta. La huella incluye el turno. Editar, sustituir el proyecto o cambiar de turno la descartan y la política pide otro cálculo.

## 3. HECHOS OBSERVADOS (pruebas locales, 2026-11-13)

Extensión MV3 real cargada en un navegador con perfil temporal, frente al Gartic simulado. Sin red.

| Batería | Resultado |
|---|---|
| `tests/capas-nucleo/todas.mjs` (27 nuevas de la solicitud: Q1–Q27) | **181/181** |
| `tests/lab/capas-planificador-servicio.mjs` (Chrome) | **34/34** (79 s) |
| `tests/lab/capas-composicion.mjs` (Chrome): cálculo, edición, tiempo insuficiente, 321/321, corte de socket y reanudación | **17/17** (114 s) |
| `tests/lab/capas-composicion.mjs` en **Brave con Shields activo** | **17/17** (113 s) |
| `tests/lab/capas-planificador-entornos.mjs` × 5 entornos | ver tabla siguiente |
| `tests/lab/capas-raster-ab.mjs --navegador brave` | 12/12 |
| `tests/lab/capas-ilustracion.mjs` (`mini`, `naturales`, `contenidos`) | 23/23, 20/20, 25/25 ([informe](CAPAS_ILUSTRACION_PRUEBA.md)) |
| Regresiones: `tests/*.cjs` y `tests/*.js` | **45/45** |
| `capas-envio` 21/21 · `capas-locales` 22/22 · `capas-validacion` 22/22 · `capas-rendimiento` 4/4 · `capas-envio-interrupciones` 8/8 · `capas-composicion-modelo` 25/25 · `hud-ventanas` 26/26 · `microlab-simulado` 15/15 | PASS |

### Entornos (`capas-planificador-entornos.mjs`, mismo fixture en el turno 0)

| Entorno | Lecturas en la página | Lecturas en el documento oculto | Sonda | Resultado en Capas |
|---|---|---|---|---|
| Chrome 157 | exactas | exactas | `0745481a` | **321 aceptado** (8/8) |
| **Brave, Shields activo** | **alteradas** (536 px de un color sólido; 494 px dependientes del contenido) | **exactas** | `0745481a` | **321 aceptado** (8/8), sin pedir cambios |
| Brave, Shields desactivado (preferencias del perfil temporal) | exactas | exactas | `0745481a` | **321 aceptado** (8/8) |
| Chrome `--disable-gpu` (ráster de CPU) | exactas | exactas | `d8324fc3` | **bloqueado**: «ráster sin validar en el álbum real (huella d8324fc3, cpu…)» (6/6) |
| Chrome `--enable-features=SkiaGraphite` | exactas | exactas | `ea432544` | **bloqueado**: no determinista y sin validar (6/6) |

### Criterio A: fixture de referencia desde Capas y por el servicio

`speedpaintFail.json`, turno 0: instantánea `294b3172a5476848`; ráster `0745481a`; **321 operaciones = 126 pinceles (6 predictores) + 195 rectángulos**; 0 px en la zona borrada (1151 px); fuera de la zona, igual que publicar sin borradores; plan **idéntico operación a operación** al validado en el álbum real (`laboratorio/multicapa/planes/speedpaintFail-raster-album-321.json`), cuya predicción coincidió con el álbum real con 0 px (P2–P4, U1).

### Lo que cubre la batería del servicio

- **P** ciclo de vida: sin documento al arrancar, creado una vez, reutilizado, cerrado por inactividad y recreado.
- **M** 14 mensajes malformados rechazados como `entrada` con su motivo, incluida la **instantánea modificada** (un punto cambiado con la misma huella) y la demasiado grande.
- **R** remitentes: la página no tiene canal; un content script no alcanza el documento oculto; una pestaña que no es de Gartic no obtiene plan; el documento abierto en una pestaña es inerte.
- **C** doble solicitud (`sustituida`), colisión de identificadores (`duplicada`).
- **X** cancelación a mitad de cálculo y límite de tiempo (el documento se cierra y se recrea).
- **W** worker detenido con documento vivo (el huérfano se cierra, se crea otro, 321); worker detenido a mitad de cálculo (sin plan, nunca uno a medias); recuperación en la solicitud siguiente.
- **U** desde Capas: turno 0; edición durante el cálculo (el resultado anterior no se aplica); reintento tras perder el worker; bloqueo con motivo si el cálculo no termina y recálculo al editar; cambio de turno a mitad de cálculo; 0 tramas y 0 «listo».

### Transporte y libro (simulado)

321/321 tramas `d:1`, idénticas al plan y en su orden, ids consecutivos, un solo envío con doble clic, 0 READY. Tiempo insuficiente: no se inicia. Corte de socket: «envío parcial», sin reenvío; «Comprobar y reanudar» completa con la lista del servidor sin duplicados. Igual en Chrome y en Brave con Shields.

## 4. HIPÓTESIS (no demostradas)

- Que el ráster del documento oculto en el **Brave personal del usuario** dé `0745481a`. Aquí lo da en Brave sin ventana con perfil temporal y la misma GPU; los diagnósticos anteriores del usuario apuntaban a lecturas alteradas, no a otro ráster. Si allí no coincidiera, quedará bloqueado con el motivo del ráster.
- Que el álbum real, visto en Brave, se pinte con el ráster validado. La alteración de Shields afecta a las lecturas, no al pintado; no se ha medido en un álbum real.
- Que el motivo de creación `DOM_PARSER` sea aceptable para una futura revisión de tienda. La API no ofrece un motivo específico para lienzos; funciona en Chrome 157 y Brave 157.

## 5. Bloqueos que se conservan

Opacidad de capa < 100 %, formas, lazo y relleno, más de 24 borradores, más de 400 operaciones, heredado o fondo, algo ya enviado en el turno, modo no estándar, sin reloj fiable o sin tiempo, predicción no exacta, ráster sin validar o no determinista, lecturas alteradas en el propio documento oculto, navegador sin `chrome.offscreen`, cálculo que no termina. Sin el ajuste, todo como antes.

## 6. Problemas restantes

1. **Sin validar en Gartic real:** la integración completa (extensión con Capas, servicio oculto y envío). Solo lo está el plan de 321.
2. **Sin medir en ventana normal ni en el perfil del usuario:** todo se ejecutó sin ventana y con perfiles temporales.
3. **Límite de 400 operaciones:** la ilustración con borrados «naturales» necesita 580 y queda bloqueada ([informe](CAPAS_ILUSTRACION_PRUEBA.md)). En real solo se han medido lotes de hasta 321.
4. **Ráster de otro equipo:** solo esta máquina (NVIDIA, D3D11).
5. **No ejecutadas** (larga duración o Chrome 9223, sin autorización): `run-fixtures` completo, `run-plan`, Night Lab. Sin ellas no se declara una candidata completamente validada.
6. `GLTCapasPlanificador.ajustarTiempos` existe en el worker para ensayar tiempos; ningún mensaje lo alcanza (solo el depurador del propio worker).
7. Observado en el arnés, no investigado: con un proyecto vivo de un turno anterior, el borrador **guardado en el almacenamiento** no se ofrece al montar si el estado del turno nuevo aún no ha llegado (se ofrece el proyecto anterior en memoria). Es anterior a este cambio.
   - **Investigado (2026-11-13, `ac62a55`):** el defecto que afectaba a la recuperación era otro: al pasar por un turno sin dibujar ni restaurar, el proyecto vacío de ese turno sobrescribía en el almacenamiento el borrador del anterior (perdido también tras recargar). Corregido; `tests/lab/capas-borrador-turnos.mjs` 3/5 → 5/5. El caso «estado del turno aún no llegado» se resuelve solo: al llegar el turno, `vigiaTurno` guarda el proyecto en memoria y lo ofrece. Queda por diseño una sola ranura: dibujar en el turno nuevo sustituye el borrador anterior (exportar el JSON para conservarlo).
8. **K1** (recarga con todo enviado) pasa en EXP4: `capas-envio-interrupciones` 8/8 sobre el paquete y tras la corrección. El fallo de la base `e265acc` no se reproduce aquí.
9. **Límite de 400:** se aplica al **plan calculado** (`validarComposicion`), no al cálculo (la solicitud admite 424 = 400 + 24 borradores, y el plan de 580 se calcula y se bloquea). Es un límite de **transmisión** prudente: en real solo se han medido 321 en un turno. Para ampliarlo hace falta una partida individual SLOW con un plan de 401–580 operaciones validado en local, comprobando en el álbum las N operaciones en orden, ids consecutivos, duración dentro del turno y 0 px frente a la predicción.

## 7. CAMBIOS PROPUESTOS (requieren autorización)

- Una partida real individual según el protocolo del §8.
- Medir el diagnóstico en el Brave personal (exportar el diagnóstico de composición desde el panel, sin partida de grupo).
- Decidir si se amplía el límite de 400 tras medir un lote mayor en real.

## 8. Protocolo mínimo para una prueba real (PENDIENTE DE AUTORIZACIÓN; no ejecutado)

Objetivo único: comprobar que la **integración** (no el algoritmo) produce en el álbum real lo mismo que en simulado.

1. Instalar `dist/glt-4.7.0-capas-composicion-exp4` en el perfil de laboratorio. Abrir la guarda del laboratorio con presupuesto: **1 partida, 1 envío, 0 READY, 6 minutos**.
2. Sala privada propia, **un solo participante** verificado por captura y CDP antes de START. NORMAL, SLOW (300 s).
3. En Core: «Capas» y «Repintado multicapa (experimental)». En el panel: «Más» → «Importar JSON…» → `speedpaintFail.json` → «Usar importado» (dos pulsaciones).
4. Esperar «Composición: 321 operaciones · ≈45 s». **Criterio de aborto antes de enviar:** cualquier otra cifra, cualquier bloqueo o una sonda distinta de `0745481a` → no enviar, exportar el diagnóstico y cerrar.
5. Pulsar «Enviar ahora» **una vez**. No pulsar «Listo».
6. Si el envío se detiene (socket, turno): **no reintentar ni pulsar «Comprobar y reanudar»**; exportar el diagnóstico y dejar que el turno termine.
7. Al terminar el turno, consultar el álbum; guardar la lista del evento 9 y el ráster del álbum.
8. Comparar con `research-tools/fidelity/multicapa-analisis-321.mjs`: 321 operaciones iguales byte a byte al plan, ids consecutivos, 0 px frente a la predicción.
9. Cerrar el navegador con `Browser.close` y verificar el cierre. Sin segundo intento automático: un fallo se analiza con la evidencia antes de pedir otra partida.

Variante B (después, autorización aparte): el mismo protocolo en Brave con Shields activo.

## 9. Envío automático y turno sin límite (2026-11-13, `79a0968`, `7238cc2`; instalable exp5)

**HECHOS (reproducidos en Gartic simulado):** con «Enviar automáticamente» desactivado, (1) «Enviar ahora» se ofrecía mientras se preparaba la composición y la orden quedaba pendiente: disparaba el envío al terminar el cálculo, también tras editar; (2) la capa en vivo enviaba lo nuevo al momento. `capas-envio-ajuste` 4/7 → 7/7. El diagnóstico del usuario (turno 0, «enviando», 2 encoladas y 0 escritas) no incluía el ajuste: no permite saber qué ruta inició aquel envío. Ahora se registran el ajuste, la orden explícita y el origen de cada inicio.

**HECHOS (bundle de referencia, lectura estática):** OBRA MAESTRA (`mode` 20) impone `speed:7`. Con las velocidades 4, 6 y 7 el turno empieza con `timeStarted:false` (reloj detenido, clase `lock` en `.time`) y arranca con la acción 25; entonces dura r/4 (37,5 s en dibujo). En una reconexión, `timeStarted` llega en el estado del servidor.

**Implementación:** `estadoTemporal()` da LIMITADO_CONFIRMADO, ILIMITADO_CONFIRMADO o DESCONOCIDO. ILIMITADO exige ver el reloj nativo detenido en la pantalla de dibujo, estar en solitario y que la velocidad, si se conoce, sea de reloj detenido. En ILIMITADO la composición se envía con «Enviar ahora» (nada automático, porque no hay plazo). Si el reloj arranca, pasa a DESCONOCIDO. `capas-ilimitado` 11/11 (Chrome y Brave sobre exp5).

**HIPÓTESIS / pendiente:** que el reloj real de OBRA MAESTRA muestre `.time.lock` durante todo el turno en solitario y que solo el anfitrión lo arranque. Hay que medirlo en una partida individual (solo observación, autorización para partidas individuales ya concedida) antes de dar ILIMITADO por validado en real. Si Gartic cambia la clase o el elemento, el resultado es DESCONOCIDO (bloqueado).

## 10. Rendimiento del lienzo con proyectos grandes (2026-11-13, `2a7ce6a`…`cb3c114`; instalable exp6)

**Causa (HECHO, perfil de CPU con el proyecto real `1283trasosconborrador.json`: 7 capas, 488 entradas, 12 borradores, ~41 000 puntos):** el detector conservador de borradores entre capas (`geometria.tocan`, llamado por `planificar()` desde `necesitaComposicion` y `planDe`) se ejecutaba en cada decisión de la política (cada 400 ms) comparando cada borrador con todo lo de debajo, segmento contra segmento, sin descarte previo. Eran unos 4 s de CPU por decisión, así que el hilo de la página estaba ocupado siempre, también en reposo. No eran ni las miniaturas, ni el repintado de capas, ni el service worker.

| Proyecto real (misma entrada CDP: 3 trazos de 25 puntos) | Antes (exp5) | Después |
|---|---|---|
| pointerdown → fotograma, p50 | 1414 ms | 11 ms |
| pointermove → fotograma, p50 / p95 | 1516 / 2170 ms | 14 / 28 ms |
| pointerup → fotograma, p50 | 3139 ms | 56 ms |
| fotograma p50 / p95 (dibujando) | 667 / 799 ms | 7 / 14 ms |
| tareas largas al dibujar (máx.) | 188 (1506 ms) | 1 (54 ms) |
| reposo: fotograma p50 / tareas largas | 667 ms / 7 | 7 ms / 0 |

Sintéticos (entradas del proyecto real en sus capas): 100 y 400 ya eran fluidos antes (pocos borradores con geometría debajo). Con 1000 después: pointermove 14/15 ms (p50/p95). El de 1000 «antes» no se midió (superaría los 5 min por batería). El coste no depende del número de acciones, sino de **borradores × geometría de debajo**.

**Correcciones, sin cambiar resultados:**
1. Descarte por cajas en `tocan` y primitivas memorizadas (214 919 parejas, 0 diferencias frente a la comparación exhaustiva).
2. FNV-1a 64 en mitades de 32 bits (mismas huellas; la instantánea del proyecto real sigue siendo `ec33174046e3e041`).
3. El guardado del proyecto completo no cae en mitad de un trazo (pointermove p95: 45/60 → 21 ms).
4. «Enviar ahora» no se ofrece con un estado anterior a la última edición (lo destapó E3 al desaparecer la lentitud).

Estado final idéntico antes y después con la misma entrada: huella de la instantánea, operaciones del plan, imagen de cada capa e historial. El algoritmo de composición, el límite de 400, el protocolo y el emisor no cambian. Un intento de posponer el pulso de la política durante el trazo no mejoró nada medible y se descartó.

**Coste restante (medido):** pointerup ≈ 55–100 ms. Se reconstruye la capa entera desde su historial (`GLTTurnRender.draw` + `getImageData`/`putImageData` y `commitChange` del pintor), para que lo visto sea idéntico a lo reconstruido. Hacerlo incremental cambiaría píxeles de antialias (medido antes: ~1000 px), así que no se toca sin una validación aparte.

**Reloj «00:02» frente a ILIMITADO_CONFIRMADO (HECHO, bundle):** con las velocidades 4/6/7 Gartic muestra en un `<p>` el tiempo **transcurrido** desde el inicio del turno en **horas:minutos** (`floor(ms/60000)`), actualizado cada 10 s y también con el reloj detenido. «00:02» = 2 minutos transcurridos, compatible con un reloj detenido; no es una cuenta atrás. Al llegar el evento 25 desaparece la clase `lock` en el mismo repintado y el siguiente pulso de Capas (≤400 ms) pasa a DESCONOCIDO. El diagnóstico (`relojGartic:true`) es de su propio instante y no demuestra nada sobre la captura.

## 11. Seguridad del envío: «Detener envío» y paradas (fase A, 2026-11-13; `d183443`…`ff794fd`; instalable exp7)

**Causas (HECHOS, reproducidas en Gartic simulado):**
1. No había forma explícita de detener una publicación en curso.
2. Una parada que no fuera de socket o de recarga se reanudaba **sin la lista** (`reanudarSiSeguro()` sin conciliar). Con el automático activado podía volver a enviar sola.
3. La pestaña oculta no detenía el envío: Chrome limita los temporizadores a 1 s o más.
4. **El libro no se guardaba durante el envío.** Tras recargar a mitad, el proyecto restaurado no sabía nada de lo escrito y un envío posterior lo duplicaría (`capas-detener` D7).
5. Tras recargar, Lienzo podía volver a montarse y el borrador dejaba de ofrecerse, porque el proyecto vacío se anotaba como vivo. Esta es la causa del K1 intermitente desde `e265acc`.
6. Revisión de Codex: detener justo tras el `d:1` de un trazo lo dejaba truncado (L2), y una ocultación breve no detenía el envío (L5).

**Comportamiento ahora:**
- «Detener envío» es idempotente. Deja de alimentar el emisor, retira lo encolado sin escribir y deja terminar la única operación ya empezada. Nunca reenvía nada.
- Lo ya escrito sigue en Gartic: **detener no lo retira**.
- Tras detener, ocultar la pestaña, perder el socket o recargar, solo se continúa con «Comprobar y reanudar» (conciliación con la lista del turno), también con el automático activado.
- Los tres niveles se muestran por separado: **escritas en el socket**; **comprobadas con la lista del turno** (el modelo del emisor: la última lista del servidor más lo escrito; con el socket intacto, TCP entrega en orden); **álbum sin verificar**, que GLT no lee nunca.
- El libro se guarda al abrir el plan y cada segundo como máximo (marca `enCurso`). Al importar un plan guardado a mitad, lo planificado queda «incierto»: nunca se reenvía sin conciliar.
- Si el reloj detenido arranca durante el envío, se avisa y queda en el diagnóstico. El envío sigue, porque pararlo no evitaría el parcial.

**Pruebas:**
- `capas-detener` 10/10, nueva: doble clic, capa sin composición con el plazo encima y el automático activado, pestaña oculta de verdad, cambio de turno, recarga a mitad sin duplicados, arranque del reloj y 0 «listo».
- Batería adversaria de Codex (`exp/glt-capas-detener-revision`, `735f606`): L1, L3, L4, L5, L8, L9 y L10 OK; L2 correcta en el producto (fallo de supuesto de la prueba); L6 y L7 descritos abajo.
- `capas-envio-interrupciones` 8/8 en 4 de 4 ejecuciones.
- Resto: composición 17/17, envío 21/21, ajuste 7/7, ilimitado 11/11, locales 22/22, validación 22/22, borrador entre turnos 5/5, servicio 34/34, núcleo 197/197, Node 45/45.
- Lápiz: sin cambios frente a exp6 (mismo estado final; diferencias dentro del ruido).

**Limitación (decisión pendiente):** tras recargar **a mitad** de un envío, ese envío no puede continuarse en el mismo turno. Lo escrito en el último segundo antes de recargar no tiene id en el libro y queda incierto. Ninguna prueba ha producido duplicados. Continuar exigiría conciliar por contenido con la lista del servidor (casos L6 y L7 de Codex).

## 12. Optimización exacta del plan (fase B, 2026-11-13; `c38aed2`, `caac467`; rama `exp/glt-capas-optim-exacta`; instalable exp8)

Implementación propia, `optimizar.mjs` → `capas-optimizador.js`. El laboratorio de Codex (PUBOPT, `c3d840d`) solo sirvió de referencia de resultados. Se ejecuta en el documento oculto, después del planificador y con su mismo ráster, **solo si el plan base supera 400**:
1. **Omite** pinceles que no cambian la imagen. Cada prueba se limita a la caja conservadora del pincel y redibuja solo las operaciones que la tocan.
2. **Reempaqueta** los parches contra la imagen del plan base.
3. **Verifica** la imagen RGBA completa; si cambia un solo canal, se conserva el plan base.

La validación de Capas admite originales omitidos **solo** con esa prueba (plan base > 400, imagen idéntica y subsecuencia ordenada del plan base). El límite de 400 no cambia.

| Caso (HECHOS, local) | Plan base | Optimizado | Tiempo | Imagen frente a base |
|---|---|---|---|---|
| Proyecto real del usuario | 1283 | 1190 (24 pinceles omitidos; 874 → 805 parches) | 3,5 s | 0 canales distintos; sigue bloqueado |
| speedpaintFail | 321 | sin cambios en el producto (ya cabe; aislado: 291) | — | — |
| speedpaintFail + 97 trazos tapados | 418 | **298, publicable** (90 omitidos, parches reempaquetados) | 1,5 s | 0 canales; enviado y álbum reconstruido idéntico |

Lápiz (`glt-perfil`, tres mediciones): sin impacto demostrable frente a la fase A. El optimizador no aparece en la CPU de la página. Memoria: **estimada, no medida**, en unos 20 MB transitorios en el documento oculto (imágenes de 1516×848×4 y máscaras); `performance.memory` no daba una cifra útil.

**Pruebas:** núcleo 204/204, `capas-optimizacion` 5/5 (nueva), modelo 25/25 (el plan de 321 sigue byte a byte), servicio 34/34, composición 17/17, detención 10/10 y Node 45/45.

**Pendiente:** el plan optimizado (≠ plan base) no se ha publicado en Gartic real; solo el de 321 sin optimizar lo está. Sin la búsqueda global de Codex (1180), que costaría unos 15 s por cálculo.

## 13. Recuperación exacta de una publicación interrumpida (EXP9, 2026-11-13; `d185f23`…`9dd8e98`; rama `exp/glt-capas-recuperacion`)

### Auditoría: qué se puede verificar (HECHOS, código y bundle de referencia)
| Dato | Verificable | Fuente y garantía |
|---|---|---|
| Turno | Sí | `turnNum` del estado del servidor |
| Sala o partida | **No directamente**: no se guardan códigos de sala | Indirecta: la lista del servidor debe empezar por la `base` registrada y contener un prefijo del plan, algo prácticamente imposible en otra sala o turno |
| Plan exacto | Sí | `libro.composiciones[].items`, congelado al abrir y guardado con la huella de integridad del proyecto |
| Lo publicado: contenido, orden e ids | **Sí** | Lista `draw` del estado que el servidor envía al reconectar o recargar (`turnLog`, origen `s`) |
| Escrito en el socket | Solo localmente | Despacho `written` del emisor, guardado cada ≤1 s. **No es confirmación** |
| En vuelo o incierto | Se resuelve con la lista | Tras recargar, lo no comprobado queda «incierta» hasta conciliar |

### Garantías que se dan (y las que no)
- **Se continúa solo si** la lista del servidor = `base` + **un prefijo exacto del plan**: mismo contenido (todos los campos salvo el id), mismo orden, ids únicos y coherentes con los anotados. Se reanuda exactamente desde la primera operación ausente.
- **No se depende de contadores locales.** Lo que el libro creía escrito, pero el servidor no tiene, se trata como ausente; lo que el libro no llegó a anotar, pero el servidor sí tiene, cuenta como comprobado.
- **Operaciones de varios mensajes:** en la composición cada operación es un único `d:1` completo (`mergeCreate` exigido en la verificación previa). Un trazo incompleto en el servidor no coincide en contenido y **bloquea**.
- **Checkpoint perdido o dañado:** si el turno ya tiene operaciones en el servidor que el proyecto no registra, no se publica una composición nueva encima.
- **Lo que NO se garantiza (HIPÓTESIS):**
  - Que la lista enviada por el servidor al reconectar incluya **todo** lo que procesará del socket anterior. Si el servidor procesara una trama del socket viejo **después** de enviar el estado al nuevo, esa operación parecería ausente y se reenviaría (duplicado). TCP entrega en orden y el cierre llega tras los datos, pero no está medido en Gartic.
  - Que una recarga en una **sala anónima en solitario** conserve la sala. Medido el 2026-11-01: «Recargar la pestaña pierde la sala anónima en solitario». En ese caso no hay nada que recuperar y la comprobación bloquea (otro turno o estado remoto).
  - Que nadie entre a mitad de partida: tras recargar se usa la marca `solitario` de la composición.
- **Envío por capas (sin composición):** sigue con la conciliación por id. Tras recargar a mitad, lo incierto bloquea; no hay recuperación por contenido.

### Ids
Tras recargar, el `nextId` del emisor es aleatorio (100000–199999). **Riesgo razonado, no reproducido de forma determinista:** podía coincidir con ids que ya están en el turno. Ahora sube por encima del mayor id de la lista del servidor (R6: los nuevos empiezan en máx + 1).

### Pruebas
- Núcleo 220/220, con 16 pruebas nuevas de conciliación: prefijos de 0, k y n; otro estado remoto; contenido u orden distinto; trazo incompleto; extras; huecos; ids repetidos o distintos; sin base; idempotencia; sufijo exacto.
- `capas-recuperacion` R1–R6 en verde, por separado. R1/R2: 60 escritas, 53 conocidas por el libro → 321 exactas sin duplicados.
- Regresiones: detener 10/10, composición 17/17, envío 21/21, interrupciones 8/8, optimización 5/5, ilimitado 11/11, locales 22/22, validación 22/22, borrador entre turnos 5/5, servicio 34/34, modelo 25/25, ajuste 7/7 y Node 45/45. Lápiz sin cambios frente a EXP8.

### Revisión adversaria (Codex escribe; el coordinador ejecuta) — `exp/glt-capas-recuperacion-revision` `9e1cf56`
**19 de 20 casos en verde**, todos con el automático activado y exigiendo cero duplicados, ninguna omisión confirmada, ninguna continuación automática y 0 «listo»:
- recargas tras 0, 1, 100 y 305 operaciones; `written` antes de guardar;
- borrador perdido o corrupto, sin publicar encima;
- doble clic y clics separados; otro turno y otra ronda;
- huecos, extras, orden, contenido e ids duplicados en la lista remota;
- doble recarga; detener y recargar.

**X19 halló un defecto real:** si el servidor no guardó la última operación escrita, el proyecto no se restauraba («solo 39 de 41 entregadas constan»). Corregido en `768ea94`: la identidad de una composición activa se prueba con la conciliación por contenido. R7: 39 en el servidor + 282 reenviadas = 321 exactas.

X16 (reconexión sin recargar) no es válido tal como está escrito; esa situación la cubren `capas-composicion` D, `capas-ilimitado` U7 y `capas-detener`. `capas-recuperacion` R1–R8 en verde.

### Experimentos controlados para validar una publicación larga en OBRA MAESTRA (pendientes de autorización)
1. **Recarga en solitario (sin enviar nada):** comprobar si la sala persiste tras recargar con y sin cuenta iniciada, y si el estado de reconexión trae `draw` con lo ya dibujado. Es la condición previa de toda la recuperación.
2. **Lista tras reconectar:** dibujar 5 trazos nativos, recargar y comparar la lista recibida con lo enviado (ids y contenido).
3. **Envío y corte limpio:** composición de ≤400 operaciones en OBRA MAESTRA (reloj detenido); «Detener envío» hacia la mitad; recargar; «Comprobar y reanudar». Álbum = plan en los 4 canales; ids únicos.
4. **Recarga a mitad sin detener**, para medir la carrera socket viejo / estado nuevo: repetir 3–5 veces y comprobar cero duplicados en el álbum.
5. Solo después, y con autorización aparte, discutir publicaciones de más de 400 operaciones. Este cambio no toca el límite.
