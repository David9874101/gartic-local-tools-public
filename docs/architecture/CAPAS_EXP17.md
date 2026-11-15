# EXP17 · Primera apertura de la vista, cancelación al dibujar y recuperación (2026-11-14)

Rama `exp/glt-capas-exp16-fidelidad-vista`, sobre EXP16 (`809b688`). **Sin partidas reales.**

**Sin cambios:**
- el plan B validado y su optimizador, el emisor, el protocolo nativo y el pintor;
- el límite prudencial de 1190 y `VALIDACIONES_REALES`;
- la estable `a88380c` y `main`.

El cambio de producto está solo en `Modulos/Lienzo/capas/capas-lienzo.js`, en la vista «Como se publicará».

**Evidencia:**
- `research-tools/results/fidelity/exp17-primera/`: estadística de primeras aperturas;
- revisión de Codex en la rama `exp/glt-capas-exp17-codex` (`b7acefe`, `docs/architecture/EXP17_REVISION.md`).

## Commits
| Commit | Contenido |
|---|---|
| `46ffcac` | Prueba de cancelación C1–C5 (sin cambio de producto) |
| `5ef84ef` | Recuperación en dos invocaciones (R1–R7 y `--solo R8`) |
| `70b7e68` | La vista se verifica antes de declararse exacta |
| `67a5cd4` | La verificación no bloquea el hilo con listas grandes |
| `c5eb8c8` | Corrige F1, F2, F4 y F5 de la revisión de Codex |
| `b2a2434` | Pruebas reforzadas: `capas-vista-robustez`, P1t, `--solo` estricto y 12 movimientos |

## Prioridad 1 · Primera apertura de la vista
### HECHOS
- **Con el código de EXP16:** la primera apertura tras cargar la página difiere del plan en 1 px en 6 de 22 aperturas. EXP16 midió 4/10 y este trabajo 2/12, cada apertura en un navegador nuevo.
  - Los píxeles varían: (727,357) a ±1 y (739,29) a ±14.
  - El plan pintado después en lienzos nuevos coincide siempre consigo mismo y con el álbum real de 1190: 0 px en todas las ejecuciones (`capas-vista-primera.mjs`).
- **Sin la extensión no se reproduce:** en una página `about:blank`, con navegador nuevo en cada ejecución y la página real del álbum, la primera pintura es igual a la segunda y la tercera en 12/12 (`laboratorio/fidelidad/vista-primera-pintura.mjs`). Depende, por tanto, del estado previo de la GPU de la página con GLT.
- **Coste de una lectura:** leer un lienzo que la GPU aún no ha rasterizado bloquea el hilo mientras lo rasteriza.
  - Con 3316 operaciones, 120–250 ms.
  - `createImageBitmap` y esperar dos fotogramas no lo evitan.
  - Si el lienzo está en el escenario unos fotogramas, el compositor lo rasteriza fuera del hilo y la lectura baja a unos 14 ms.

### HIPÓTESIS (no demostradas)
- El ráster de GPU de una lista larga depende de recursos compartidos de la página, como el atlas de trayectos de Skia o las cachés de sombreadores, cuyo estado en la primera pintura depende de lo dibujado antes y del momento.
- Es coherente con la causa 3 de EXP16 (el ráster depende del historial), pero el mecanismo interno no se ha medido.

### Solución: verificación sin tolerancia, no un repintado a ciegas
La vista ya no se declara exacta sin comprobarlo.
1. Al abrir la vista se pinta como antes, con el plan admitido, en un lienzo nuevo, en una tarea y con el contexto por defecto.
2. En tareas posteriores se pinta la **misma lista** en un segundo lienzo independiente. Se coloca un momento debajo de la vista para que el compositor lo rasterice y se lee tras `2 + ⌈n/250⌉` fotogramas. Esa espera no decide el resultado.
3. Se comparan los dos lienzos píxel a píxel:
   - si coinciden, queda **«verificada»**;
   - si difieren, se pinta un tercero. Si el segundo y el tercero coinciden, se muestra esa pintura confirmada («verificada», `corregida:true`). Si no, el panel dice **«Vista previa no verificada»**.
4. Solo se sustituye lo que se ha demostrado distinto, y por una pintura confirmada por otra independiente.

El estado se expone en `GLTCapas.composicion.vista`, también sin composición, con:
- `verificacion`, `corregida` y `msVerificacion`;
- `pasosMs`: la duración de cada paso en el hilo.

**Alcance del veredicto** (revisión de Codex, F3):
- «Verificada» significa que **dos pinturas independientes de esta sesión coinciden exactamente**.
- No es una garantía universal frente a cualquier pintura futura, ni frente a la que haga el propio Gartic. Un control inducido en el que las pinturas 2 y 3 comparten el mismo error la declara verificada. No se ha observado de forma espontánea.

### Resultados
| Caso | Aperturas | Vista final frente al plan y al álbum | Corregidas | Pasos en el hilo |
|---|---|---|---|---|
| Real, plan de 1190 | 23 (10 + 9 + 4), navegador nuevo cada una | **0 px en todas** | 7 | 2–28 ms |
| Sintético de 3000 (plan de 3316) | 7 | **0 px en todas** | 3 | ≤ 21 ms; antes del paso por el compositor, hasta 250 ms |

- **Pruebas de la vista** (`capas-vista-publicacion`, 10/10):
  - V1b: primera apertura verificada y exacta;
  - V6: control negativo; si las pinturas no se repiten, queda «no verificada» y el panel lo dice;
  - V7: si solo difiere la primera, se sustituye por la confirmada.
- **Medidas de Codex:** proyecto real, sin tareas de 50 ms o más y un intervalo máximo entre fotogramas de 20,8 ms. Con 3316 operaciones, la tarea de apertura de 99 ms ya existía en EXP16 (A/B sin sonda).

## Prioridad 2 · Cancelación al empezar a dibujar
### HECHOS (`tests/lab/capas-cancelacion.mjs`, entrada real por CDP)
Con el cálculo en curso, la cancelación ocurre **en el mismo toque**, el trazo llega entero (una entrada nueva con sus 12 movimientos), el plan final es el de la huella vigente y no sale nada:

| Caso | Resultado |
|---|---|
| C1 centro del dibujo | 5/5 |
| C2 margen (vista girada 45°; native-canvas reenvía el toque) | 5/5 |
| C3 toque sobre el panel | No cancela ni dibuja: 3/3 |
| C4 borrador por atajo | 5/5 |
| C5 3000 acciones, durante el cálculo | 5/5 |

- **Codex** añadió lápiz y táctil por CDP (5/5 cada uno). También probó deshacer por atajo, visibilidad y cambio de capa durante el cálculo: todos acaban con el plan de la huella correcta. El caso de reordenamiento no llegó a producir la edición y queda **pendiente**.
- **El código de EXP16 ya lo cumplía:** EXP16 da los mismos resultados con el instalable, así que se revirtió el cambio de producto previsto (escuchar en el escenario).
- **Rectificación de EXP16 §6:** el «hallazgo colateral» era un error de diagnóstico.
  - La capa activa del proyecto de referencia (c1) está oculta y bloqueada, así que el toque caía en la superficie. Esa capa tampoco dibuja.
  - Con una capa dibujable, el toque llega al lienzo de la capa y su escucha cancela.
- **Fallos de la prueba, no del producto:**
  - un parche de C2 no se había aplicado y el trazo no entraba nunca en el dibujo;
  - en C4, el atajo E sincroniza la herramienta con unos 30 ms de retraso, y cambiar de herramienta a mitad de un trazo lo termina. Es un comportamiento previo, igual en EXP16.
- Durante un gesto con 3000 acciones, Codex midió una tarea de 156 ms. Coincide con las tareas largas al levantar el lápiz que ya registró el perfil de EXP16 con 3000 (§5 de EXP16). Cancelar correctamente no demuestra fluidez; la fluidez se compara en «Rendimiento».

## Prioridad 3 · Recuperación
**HECHOS:**
- R8 aislado pasa siempre: en unos 60 s, 3 de 3 ejecuciones antes y 2 de 2 después.
- R1–R7 juntos tardan 278–282 s.
- La batería completa no cabe en el presupuesto de 295 s de un proceso.

**Clasificación:** presupuesto artificial insuficiente. No es un fallo del producto ni de sincronización de la prueba.
- No se amplía el tiempo: se separa la batería en dos invocaciones de menos de 5 minutos. Resultados: R1–R7 8/8 (278 s) y R8 2/2 (60 s). Codex obtuvo 8/8 (282 s) y 2/2 (61 s).
- Codex encontró que `--solo R2` daba un éxito vacío (R2 está en el bloque de R1). Corregido: R2 ejecuta su bloque y los nombres desconocidos se rechazan.

## Revisión adversaria (Codex)
| Hallazgo | Tipo | Estado |
|---|---|---|
| F1: una excepción al leer deja la verificación «pendiente» y un lienzo temporal | Defecto de EXP17 | **Corregido** (`c5eb8c8`): cada paso rechaza y termina en «no verificada» |
| F2: tras deshacer, una huella vieja sigue «verificada» hasta 400 ms | Defecto (la demora ya existía) | **Corregido:** toda edición que cambia la huella cierra la vista en el acto |
| F3: dos pinturas iguales no certifican una tercera | Límite del criterio | Documentado (alcance del veredicto) |
| F4: al cerrar no se retiran los temporales en el acto | Defecto de EXP17 | **Corregido** |
| F5: la vista queda **debajo** de las capas del editor | Defecto **heredado de EXP16** | **Corregido:** z-index por encima de todas las capas, validado con una captura de 1 px de la pantalla |

- **Pruebas:**
  - Regresión `capas-vista-robustez` 7/7 (S, B, C, giro y zoom, E, remontar y desactivar Lienzo).
  - Control con `67a5cd4`: falla S, B y C, y después aborta.
  - Mejoras de pruebas aplicadas: P1t, 12 movimientos y `--solo` estricto.
- **No se ha aplicado:**
  - un oráculo de la pantalla compuesta para toda la imagen (solo hay un píxel en S);
  - una señal explícita de la fase de optimización en C5;
  - la igualdad completa con el plan en R6.

## Regresiones (código final salvo indicación)
- Node 46/46.
- Vista 10/10, robustez 7/7, cancelación C1–C5 y primera apertura (real y 3000).
- Composición 17/17, detener 10/10, envío 21/21, interrupciones 8/8, ilimitado 11/11, locales 22/22 y validación 22/22. Este bloque y los siguientes se ejecutaron en `67a5cd4`. En el código final (`b2a2434`), que además cierra la vista desde `guardar()`, se repitieron locales 22/22, envío 21/21 y composición 17/17.
- Escala 5/5.
- Límites:
  - S3, S5 y S7 3/3;
  - S6 falló una vez por espera agotada mientras Codex usaba navegadores; repetido aparte, 3/3 dos veces en EXP17 y 3/3 en EXP16.
- Verificación A, B, D y E 7/7; recarga A 4/4, B 4/4 y F 3/3.
- Fidelidad adversaria F1 17/17, F4 23/23, F6 25/25 y F9 27/27.
- Recuperación R1–R7 8/8 y R8 2/2.

## Rendimiento frente a EXP16
Comparación de EXP16 (instalable, `1687ea1`) con EXP17 (`b2a2434`):
- arnés `capas-perfil-lienzo` con la vista cerrada;
- 3 ejecuciones alternadas por caso;
- la misma entrada: 3 trazos de 25 puntos por CDP.

Valores en ms, con los de cada ejecución entre corchetes:

| Caso | Versión | Apoyo p50 | Movimiento p50 | Levantamiento p50 | Tareas largas al dibujar |
|---|---|---|---|---|---|
| Real (488) | EXP16 | [8,4 · 8,6 · 17,1] | 13,8–13,9 | [42,0 · 42,0 · 42,2] | 0–1 |
| Real (488) | EXP17 | [9,9 · 14,0 · 14,4] | 13,9 | [41,7 · 41,8 · 55,7] | 0–1 |
| 3000 | EXP16 | [16,1 · 22,1 · 108,6] | 13,9–14,7 | [139 · 140 · 195] | 6–7 (máx. 165–190) |
| 3000 | EXP17 | [17,8 · 21,7 · 114,3] | 13,9–14,8 | [139 · 139 · 153] | 6–7 (máx. 167–173) |

- **Estado final idéntico** en las 6 parejas: instantánea, plan, imagen por capa e historial.
- **Sin diferencia significativa:** los intervalos se solapan. El apoyo con 3000 es bimodal en las dos versiones, unos 20 ms o unos 110 ms.
- **Con la vista cerrada no se añade trabajo:**
  - `guardar()` solo calcula la huella si la vista está abierta;
  - el pulso y el seguimiento de fotogramas ya comprobaban `vistaPub`.
- Las tareas largas con 3000 acciones son previas a EXP17; ya constaban en EXP16 §5.

## Sin validar
- Otras GPU, controladores y navegadores (Brave), pestaña oculta, pérdida natural del contexto de GPU y lápiz físico.
- Lo que pinta el propio Gartic en los píxeles de la primera apertura.
- El reordenamiento de capas durante el cálculo.
