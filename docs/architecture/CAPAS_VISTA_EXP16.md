# EXP16 · Fidelidad visual del editor multicapa (2026-11-14)

Rama `exp/glt-capas-exp16-fidelidad-vista`, desde EXP15 (`4d4f9e6`).
- **Sin partidas reales.**
- **Producto:** solo cambia `capas-lienzo.js` (vista opcional). Núcleo, planificador, optimizador, envío, verificación, pintor, protocolo, `VALIDACIONES_REALES` y límites son idénticos a EXP15.
- **Evidencia:** `research-tools/results/fidelity/exp16-vista/` (imágenes A, B y máscaras, `diagnostico.json`, microcasos de Chrome y Brave, determinismo). Laboratorio en `laboratorio/fidelidad/vista-*.mjs`.

## 1. ¿Cuál es la causa exacta de las diferencias? (HECHOS medidos)
Proyecto `1283trasosconborrador.json` (SHA-256 `4a4534f3…`, intacto) a 1516×848. B es el plan de 1190, pintado en plano con el contexto por defecto.

| Comparación | Píxeles distintos | Máximo | En la zona de borradores |
|---|---:|---:|---:|
| **Editor real** (cada capa con ráster de CPU, `willReadFrequently` + `putImageData`, como `painter.js` y `repintar`) frente a B | **77 325** | **128** | **780** |
| Modelo por capas con ráster por defecto (el «A» de EXP13) frente a B | 1082 | 18 | 0 |
| Editor real frente al modelo por capas | 77 480 | 128 | — |
| Publicación plana sin borradores frente a B, fuera de la zona | 0 | — | — |

**Causas, por etapa:**
1. **Ráster de CPU frente a GPU (lo dominante, unos 76 000 px).**
   - El editor pinta con contextos `{willReadFrequently:true}`: el del pintor en `painter.js:10` y el de `repintar` en `capas-lienzo.js`. Gartic, el plan B y el álbum real usan el contexto por defecto.
   - El antialias de los bordes y la acumulación de alfa bajo difieren: M1–M11 dan entre ±1 y ±193 (M6, un píxel con alfa 1 repetido 60 veces: GPU 4 frente a CPU 0 en plano y 8 en capas).
   - Aparece al rasterizar **cada trazo** en la capa: es la primera operación de cada capa.
2. **Acumulación premultiplicada de 8 bits dentro de una capa (±1, como mucho ±7 con 300 trazos).**
   - Dos trazos semitransparentes en la **misma** capa (M3): 1938 px a ±1. En capas **distintas** (M4): 0 px.
   - Aparece en el segundo trazo semitransparente de una capa: el lienzo transparente guarda color premultiplicado y alfa redondeados, y componerlo después no redondea igual que mezclar cada trazo sobre la imagen opaca.
   - Es la mayoría de los 1082.
3. **El ráster de GPU de un trazo depende del historial de dibujo de su lienzo.** Es el píxel de 18 niveles, en (958,621).
   - El trazo negro (capa visible 5, operación 53, grosor 2, opacidad 10) da (0,0,0) pintado tras 0–100 operaciones previas y (12,6,18) tras 200–213 (`vista-historial-raster.mjs`).
   - En la vista por capas cae en un lienzo con pocas operaciones; en el plano, tras 213.
   - El mecanismo interno de Skia (técnica de antialias, atlas, lotes) **no está demostrado**. Codex lo reprodujo también con operaciones que se solapan, pero no con operaciones disjuntas del área (`EXP16_REVISION.md`).

**Corrección del método:** una traza anterior atribuía (7,3,11) al plano porque leía el lienzo acelerado directamente con `getImageData`, y eso lo pasa a CPU. Todas las medidas válidas copian primero a un lienzo de CPU y leen al final. Codex añade que las lecturas o copias **entre tramos** también cambian el resultado posterior.

- **Chrome frente a Brave (M12):** 14/14 microcasos idénticos con GPU (Chrome 157.0.8103.78, Brave 157.0.8103.79).
- **CPU frente a GPU (M13):** medido en cada microcaso.
- **Tamaño CSS y DPR (M14, Codex):** no cambian el contenido del lienzo. El reescalado en pantalla no se ha medido.

## 2. ¿Se puede hacer que A = B sin tocar el motor de publicación?
**No con la vista por capas.**
- La igualdad exige reproducir la **misma secuencia de dibujo** en un **único lienzo opaco**, y la composición de capas transparentes no puede (causas 2 y 3).
- Cambiar el ráster del pintor (`painter.js`, compartido con Lienzo normal) a GPU reduciría unos 76 000 px. Seguiría habiendo diferencias y arriesgaría la fluidez, porque el pintor lee píxeles con frecuencia por diseño. No se implementa.
- Opciones A (corregir solo la composición) y D (corregir alfa donde difiere): **no alcanzan B**, por las causas 2 y 3.
- Opción C (una representación final sincronizada durante la edición): exigiría repintar en plano y en una tarea toda la lista en cada cambio. Con miles de operaciones, ese coste cae en el lápiz.

**Elegida, la opción E (y B en modo explícito):** una vista **«Como se publicará»**.
- Pinta exactamente la lista que se publica en un lienzo **nuevo** y opaco, con el contexto por defecto, todo en **una tarea** y **sin leerlo nunca**.
- La lista es el plan de composición **admitido** (`comp.items`) o, sin composición, las capas visibles en orden.
- Se muestra a petición, encima del editor, sin recibir eventos. Se cierra al tocar el dibujo y, en el pulso, si cambia la huella del dibujo.
- **Autoridad:** las capas editables. La vista es una derivación sin estado propio (se repinta en cada apertura), así que no puede desincronizarse.

## 3. Pruebas de la solución (`tests/lab/capas-vista-publicacion.mjs`, 7/7 en 6 ejecuciones)
- **V1:** la vista reabierta es idéntica (0 canales en 1516×848) al plan pintado aparte y a la **página del álbum real de 1190**, sacada de `exp14-1190-20261114-112914/sesion.jsonl`.
  - **Primera apertura tras cargar la página:** 0 px en 6 de 10 ejecuciones y **1 px a ±1** en 4 de 10, siempre en (727,357).
  - Esa medida se registra en la evidencia de cada ejecución, sin tolerancia en la comprobación.
  - HIPÓTESIS: depende del estado de la GPU de la página; las reaperturas siempre dan 0. Cuál de los dos valores dibuja el propio Gartic en ese píxel depende de su estado de GPU y **no es medible** sin capturar su lienzo.
- **V2:** el plan no cambia al abrir y cerrar la vista (huella sin ids `75877e21`, la publicada en real) y no se envía ninguna trama.
- **V3:** la capa oculta (67 trazos) no participa.
- **V4:** tocar el dibujo cierra la vista.
- **V5:** en un proyecto sin composición, la vista coincide exactamente con las capas visibles en orden; con la capa oculta difiere (20 912 px).
- **Determinismo** (`vista-determinismo.mjs`): pintar el plan en lienzos nuevos da 0 px entre repeticiones, páginas y ventanas.

## 4. Coste
- **Abrir la vista:** grabar el dibujo de 1190 operaciones cuesta 5–6 ms en el hilo de la página. El rasterizado en GPU va fuera del hilo principal.
- Codex midió 3,7 ms de grabación con 3300 operaciones sintéticas, y 30–50 ms hasta leerlas, lectura que la vista nunca hace.
- **Memoria:** un lienzo de 1516×848 (unos 4,9 MiB) solo mientras la vista está abierta.
- **Cerrada:** no añade trabajo, solo una comprobación de `null` en el seguimiento de fotogramas y en el pulso. La fluidez se compara con EXP15 en §5.

## 5. Validación y regresiones (código final, `1687ea1`)
- **B antes y después:** idéntico.
  - El cambio de producto es solo `capas-lienzo.js` (`git diff 4d4f9e6..HEAD -- Modulos`).
  - El perfil confirma el estado final idéntico entre EXP15 y EXP16: instantánea, plan, imagen por capa e historial.
  - V2: huella del plan `75877e21` sin cambios. El proyecto JSON conserva su SHA-256.
- **Regresiones:**
  - Node 46/46;
  - vista 7/7, escala 5/5 (publicación de 1190), composición 17/17, detener 10/10, envío 21/21, ilimitado 11/11, locales 22/22, validación 22/22;
  - límites S3, S5, S6 y S7;
  - verificación A, B, D y E; recarga A, B y F;
  - fidelidad adversaria F1, F4, F6 y F9 (capas ocultas, reordenamiento, corte en parches y visibilidad).
- **Fallos de la batería:**
  - `capas-envio-interrupciones`: 7/8 en la batería (K1, restauración que no llegó a ocurrir) y luego 8/8 en 3 repeticiones; EXP15 dio 8/8 en 3. Intermitente: 1 de 4 ejecuciones de EXP16, no atribuible con estas muestras. El código de EXP16 no interviene en ese flujo.
  - `capas-recuperacion`: R1–R7 en verde y luego agota su presupuesto, igual que en EXP12–EXP15.
- **Fluidez:** instalable contra instalable, EXP15 frente a EXP16, 4 ejecuciones alternadas por caso. Mediana [mínimo–máximo], en ms:

  | Caso | Versión | Apoyo | Movimiento p50 / p95 | Levantamiento | Tareas largas al dibujar |
  |---|---|---|---|---|---|
  | Real (488) | EXP15 | 17,2 [7,7–18,1] | 14,7 / 15,3 | 37,2 [36,6–51,4] | 0 |
  | Real (488) | EXP16 | 14,6 [10,9–15,2] | 14,7 / 15,4 | 36,8 [36,7–37,2] | 0 |
  | 3000 | EXP15 | 13,5 [9,4–18,4] | 14,7 / 15,5 | 183 [138–185] | 6 |
  | 3000 | EXP16 | 18,2 [8,7–23,0] | 14,7 / 15,4 | 146 [145–147] | 5–6 |

  Los intervalos se solapan: **sin diferencia significativa** en ningún sentido. En reposo, 0 tareas largas en las dos versiones.

## 6. Hallazgo colateral (no corregido)
> **Rectificado en EXP17** (`CAPAS_EXP17.md`, prioridad 2): era un error de diagnóstico. La capa activa del proyecto de referencia (c1) está oculta y bloqueada; con una capa dibujable, el toque llega a su lienzo y la escucha de EXP10 cancela en el mismo toque (`capas-cancelacion.mjs`, C1–C5, igual en EXP16). Además, la vista de §2 quedaba **debajo** de las capas del editor (z-index): corregido en EXP17 (`c5eb8c8`).

La escucha `pointerdown` que EXP10 puso en el lienzo de cada capa para cancelar el cálculo de la composición al empezar a dibujar solo recibe toques reenviados desde los márgenes. Los toques directos sobre la superficie los gestiona el pintor sin ese evento del DOM: lo demostró V4 al usar el mismo enganche. Moverla al escenario cambiaría el comportamiento medido en EXP10 y requiere su propio perfil. Queda **pendiente**.

## 7. Revisión independiente (Codex)
`exp/glt-capas-exp16-codex`, `a0e270d` (`docs/architecture/EXP16_REVISION.md`, `laboratorio/fidelidad/codex-exp16-*.mjs`; 195 comparaciones RGBA y 11/11 controles del modelo).
- Confirma la cuantización alfa y la dependencia del historial, aunque el mecanismo interno sigue sin demostrar.
- **Contraejemplos:** reutilizar el lienzo, repartir el dibujo entre fotogramas o leer entre tramos cambian píxeles (3–32 px, hasta 23 niveles). Con `flush` llega a 353 590 px.
- **Recomienda:** lienzo nuevo, una tarea, el plan **admitido** (no recalcularlo), invalidar por huella y no prometer identidad universal con el álbum. Todo está aplicado.

## 8. Sin validar
- La composición real en pantalla de las capas del editor (compositor del DOM y escalado CSS) a resolución nativa: la ventana del laboratorio mide 1280×900.
- Lo que pinta el propio Gartic en el píxel de la primera apertura.
- Otras GPU, controladores y navegadores, y Display-P3 o color lineal.
