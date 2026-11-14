# EXP10 · Publicación escalable sin límite fijo de trazos (2026-11-13)

Rama `exp/glt-capas-escalable` (desde EXP9 `61e6755`): `91356f0`, `de45244`, `35bf5b1` y `b409d14`. Solo Gartic simulado. **Que el servidor falso acepte 3000 operaciones no demuestra que Gartic real lo haga.**

## 1. Inventario de límites (antes → ahora)
| Límite | Dónde | Tipo | Antes | Ahora |
|---|---|---|---|---|
| Operaciones del plan | `COMPOSICION.maxOps` | GLT, prudencial | 400, tope duro | **Compuerta explícita** «sin verificación en Gartic real» (400; medido en real: 321/353): por encima, solo con permiso del usuario |
| Acciones de entrada | `SOLICITUD.maxOps`, `planificador-sw` | GLT | 424 | **Sin tope**: presupuesto de números (4 M) y de bytes del mensaje (16 MB) |
| Borradores | `COMPOSICION.maxBorradores` | GLT | 24 | **Sin tope**: con más de 24 se omite la búsqueda de predictores (exacto igual) |
| Tamaño del mensaje al servicio | `LIM.maxBytes` | GLT, bajo el máximo de Chrome (64 MiB) | 1,5 MB | 16 MB |
| Tiempo del planificador | `LIM.tiempoMs` | GLT | 60 s | 60 s; optimizador acotado (presupuesto de trabajo determinista, 40 s de seguridad) |
| Guardado del proyecto | `MAX_GUARDADO` | GLT; cuota de `chrome.storage.local` de 10 MB (sin `unlimitedStorage`) | 4 MB | 8 MB, y la capacidad exige que quepa en lo libre **real** (`getBytesInUse`) |
| Registro de la lista del turno | `TURNLOG_MAX` (emisor), contrato (4000) | GLT | 4000, sin comprobar | **Capacidad de recuperación**: base + plan ≤ 4000; si no, no se publica |
| Ritmo de envío | emisor 135 ms, medido 138 ms | GLT, medido en real | — | Igual (1190 ≈ 164 s; 3000 ≈ 7 min) |
| Ventana en vuelo | `VENTANA` 2 | GLT | — | Igual |
| Turno | reloj de Gartic | **Gartic** | — | LIMITADO: que quepa; DESCONOCIDO: bloqueado; ILIMITADO: aviso del arranque (37,5 s ≈ 270 operaciones) |
| Pestaña oculta | temporizadores de Chrome | Navegador | — | El envío se detiene (EXP7) |
| Lista `draw` del servidor | Gartic | **Sin verificar** | — | ¿Cuántas operaciones guarda y devuelve? Solo medido hasta 321/353 |
| Velocidad o tamaño aceptados por el servidor | Gartic | **Sin verificar** | — | Desconocidos |

## 2. Arquitectura
- **Plan inmutable y con identidad:** el plan se congela en el libro al abrirlo, junto con su huella, la instantánea y la base del servidor. Se continúa solo por conciliación de contenido (EXP9).
- **Lotes de 50:** son la unidad de checkpoint y de progreso («lote i/N»). El libro se guarda al cerrar cada lote, y entre lotes cada segundo si guardar es barato o cada 5 s si es caro. Los mensajes nativos no cambian, los ids no se reinician y nada se reordena. Una reconexión no reenvía lotes: la conciliación decide.
- **Capacidad (`capacidadPublicacion`):** compuerta, recuperación y persistencia, más el tiempo en la política. Si algo no cabe, se bloquea con su motivo; **nunca se recorta el dibujo**.
- **Barrera de 2 s:** tras un corte o una recarga, la lista del servidor solo vale si llegó al menos 2 s después del corte. Es una mitigación de la carrera socket viejo / estado nuevo, **no una prueba**; hay que calibrarla en real.
- **Optimizador:** omite pinceles redundantes y reempaqueta parches, con presupuesto determinista de trabajo; cede el control y se cancela al dibujar.

## 3. Resultados (HECHOS, laboratorio)
| Acciones | Plan | Optimizado | Plan / optimizador | Montón |
|---|---|---|---|---|
| 488 (real) | 1283 | 1190 | 1,2 s / 2,4 s | ≤8 MB |
| 1000 | 1686 | 1555 | 0,6 s / 8,8 s | 16 MB |
| 2000 | 2497 | 2323 (presupuesto agotado) | 1,2 s / 18,6 s | 23 MB |
| 3000 | 3316 | 3184 (presupuesto agotado) | 1,6 s / 19,4 s | 36 MB |

Determinista: dos ejecuciones dan el mismo plan.

- **Publicación completa de 1190** (turno sin límite, con permiso): 168 s, 24 lotes, álbum reconstruido idéntico en RGBA al plan base (0 canales), ids consecutivos, sin duplicados.
- **3000 acciones:** plan 3316 → 3187, capacidad correcta, dos lotes y «Detener envío» sin duplicados.
- **Lápiz con 3000 acciones** (EXP9 → EXP10): pointerdown p50 69 → 22 ms; pointermove p95 14,7 → 14,3 ms; pointerup 164 → 147 ms; tareas largas 13 → 6, y en reposo 11 → 0. Proyecto real y 1000 acciones: sin cambios demostrables.

**Defectos hallados por el camino:**
1. El contrato del canal descartaba los campos nuevos, así que la barrera y la recuperación no recibían datos.
2. Un cálculo «urgente» con el tiempo desconocido producía picos de 90–230 ms en el lápiz por la GPU del documento oculto.
3. La validación del plan era O(n·m).

## 3b. Requisitos adicionales (2026-11-13, segunda tanda)
Caso de referencia: `1283trasosconborrador.json`. Solo se lee; cada prueba comprueba su SHA-256 (`4a4534f3…`) al terminar.

### Presupuesto del optimizador → plan base
- **Antes (HECHO):** el tiempo solo se comprobaba durante la omisión. El reempaquetado y la verificación completa no tenían límite y podían rebasar los 60 s del servicio; entonces fallaba el cálculo entero y el proyecto quedaba bloqueado. Al agotar el presupuesto devolvía una optimización a medias.
- **Ahora:**
  - Hay un presupuesto de trabajo determinista (150 000) y otro de **tiempo total**: lo que quede hasta 45 s desde el inicio del cálculo, con comprobaciones en las tres fases.
  - Si se agota cualquiera de los dos, o si el optimizador lanza un error, se usa **el plan base**, exacto y sin optimizar. Queda anotado en `optimizacion.presupuestoAgotado`.
  - Con menos de 5 s disponibles no se intenta optimizar.
- **Prueba:** `tests/lab/capas-optimizador-presupuesto.mjs`, 7/7. Comprueba:
  - sin agotar el presupuesto: 1283 → 1190, idéntico en RGBA;
  - con el trabajo agotado: el plan base exacto, de forma determinista;
  - con el tiempo agotado en la omisión: plan base en ≈50 ms;
  - con cortes deterministas en el reempaquetado o la verificación (reloj de prueba inyectado): plan base.
- **Consecuencia (HECHO, S6 en la extensión):** con 3000 acciones se agota el presupuesto de trabajo (150 229) a los 29,8 s y se publica el plan base de 3316 operaciones, frente a las 3187 de antes. Son unas 130 operaciones más (≈18 s de envío), a cambio de no publicar nunca un resultado a medias. Con el proyecto de referencia el optimizador termina (1283 → 1190).

### Estado recuperable frente a `chrome.storage.local` (MEDIDO)
`tests/lab/capas-medida-almacen.mjs` mide, en la extensión real con Gartic simulado, el borrador guardado antes, durante y después de publicar.

| Caso | Antes de enviar | Al abrir el plan | Final (real o extrapolado) | Crecimiento por op. enviada | Escritura del checkpoint | Estimación anterior | Medida nueva |
|---|---|---|---|---|---|---|---|
| Referencia (1283 → 1190) | 0,22 MB | 0,89 MB | **0,96 MB** (real) | 60 B | 39 → 156 ms | 0,69 MB (**corta**) | 1,19 MB (×1,24) |
| 3000 acciones (3184) | 1,37 MB | 4,31 MB | **4,57 MB** (extrapolado de 162 enviadas) | 58–60 B | 299 → 1081 ms | 3,87 MB (**corta**) | 5,22 MB (×1,14) |

- **Desglose al final (referencia):** documento 236 KB; registro de operaciones 461 KB; plan congelado 239 KB; planes 24 KB. El salto se produce al **abrir** el plan, no durante el envío.
- **Cambio:**
  - La capacidad ya no estima a ojo. Suma:
    - el tamaño real del proyecto guardado (la última serialización);
    - una **cota superior** de lo que crece el libro al abrir la composición (`cotaAperturaComposicion`), comprobada contra `Libro.abrir` de 1 a 3300 operaciones (núcleo K10: nunca por debajo, como mucho 1,15× + 2 KB);
    - 256 B por operación para el registro de despacho (lo medido son unos 60 B).
  - Medida final frente a lo real: 1,21 MB frente a 0,96 MB (×1,26) con la referencia, y 5,25 MB frente a 4,56 MB (×1,15) con 3000 acciones.
  - Cuesta 1 ms con la referencia y 6 ms con 3000, una vez por composición y nunca durante un trazo. Una primera versión simulaba la apertura sobre una copia del libro y costaba 48 y 100 ms; el perfil mostró una tarea larga más con el proyecto real y se sustituyó.
  - La cuota se mide en cada pulso (como mucho una vez cada 10 s). Mientras no hay medida, la persistencia queda «midiendo» y la composición no se publica (núcleo K6).
- **Checkpoint obligatorio:**
  - Una composición no envía su primera operación hasta que consta guardado el checkpoint inicial; si falla o no se confirma en 3 s, no sale nada.
  - Si un checkpoint posterior falla (cuota llena), el envío se para con «checkpoint no guardado». La reanudación exige «Comprobar y reanudar».
  - Prueba S7 de `capas-escala-limites`: se llena la cuota a mitad del envío → se para con 48/321 enviadas y prefijo exacto; al liberar espacio, reanuda y completa exactamente las 321.
  - El defecto que encontró S7 está corregido: el error de un guardado anterior bloqueaba la reanudación aunque ya hubiera espacio.
- **IndexedDB, no justificado (HIPÓTESIS razonada con las mediciones):**
  - 3000 acciones ocupan ≈46 % de la cuota de 10 MB.
  - Crecimiento lineal medido: ≈1,5 KB por acción, así que el tope de guardado de 8 MB se alcanzaría hacia **≈5200 acciones**. Por encima, la capacidad lo bloquea con su motivo; nunca se recorta el dibujo.
  - El cuello de botella con miles de operaciones es la validación en Gartic real y la duración del envío (≈7 min con 3000), no el almacenamiento.
  - Se reconsiderará si hacen falta proyectos mayores o si escribir el checkpoint (≈1,1 s con 4,3 MB) llega a molestar.

### Capacidad técnica ≠ volumen validado en Gartic real
- `capacidadPublicacion` devuelve dos bloques:
  - `tecnica`: recuperación y persistencia, calculadas;
  - `validacion`: un HECHO con su evidencia, `VALIDADO_REAL` = **353 operaciones**, 2026-11-12. Es una partida individual SLOW con el álbum idéntico byte a byte, en `research-tools/results/fidelity/real/multicapa-plan353-20261112-194044`.
- El estado de un plan es uno de estos: `dentro-de-lo-validado` (≤353), `sobre-lo-validado-dentro-del-limite` (354–400), `sin-validar-bloqueado` o `sin-validar-con-permiso`. `probado` solo vale `true` dentro de lo validado.
- **El límite prudencial de 400 no cambia**, y no se sustituye por ningún número nuevo.
- El panel muestra las dos líneas por separado. Por ejemplo:
  - «Capacidad técnica: publicable y recuperable · lista del turno 1190/4000 · estado recuperable 1,2 MB de 8,0 MB libres»;
  - «Validado en Gartic real: 353 operaciones (2026-11-12) · este plan: 1190 → SIN VALIDAR en Gartic real».
- Pruebas: núcleo `capacidad.test.mjs` (K1–K9) y `capas-escala` S1b/S2a.

### Regresiones de esta tanda (laboratorio, Gartic simulado)
- **Commits:** `61bfaaf` (optimizador), `bc0e0c2` (técnica frente a validada) y `ba71bb6` (persistencia y checkpoint).
- **Resultados:**
  - Node 45/45 y núcleo 231/231.
  - `capas-escala` 5/5: 1190 completo, álbum idéntico en RGBA, 24 lotes.
  - `capas-escala-limites`: S5 3/3, S6 3/3 y S7 3/3.
  - `capas-composicion` 17/17, `capas-optimizacion` 5/5, `capas-optimizador-presupuesto` 7/7, `capas-detener` 10/10 y `capas-medida-almacen` REF y S3000 5/5.
  - Batería adversaria de Codex: X1, X3, X5, X8, X10 y X11 en verde.
- **Fallos que ya existían en la base `0c540b7`** (HECHO: reproducidos con el instalable anterior):
  - `capas-escala-limites` S3b falla de forma intermitente: 1 de 2 ejecuciones, tanto en la base como en la rama.
  - `capas-recuperacion` hace R1–R7 en verde y luego agota su propio presupuesto de 295 s: le falta tiempo al test.
  - HIPÓTESIS sobre S3b: tras recargar, si se restaura el borrador antes de que se confirme el turno, el vigía del turno desmonta el proyecto restaurado y lo devuelve a «borrador guardado». No se pierde nada, pero obliga a restaurarlo otra vez. No se ha tocado.
- **Fluidez (EXP6), con el proyecto real y con 3000 acciones:**
  - El movimiento del lápiz, los fotogramas, las tareas largas y el levantamiento son iguales a la base. El estado final, las imágenes por capa y el historial son idénticos; con 3000 acciones solo cambia el plan, por diseño (plan base).
  - El apoyo del lápiz con el proyecto real sale 9–20 ms desde el worktree frente a 8–9 ms desde el instalable anterior. La bisección lo descarta como efecto de esta tanda: con todo `Modulos/` idéntico a `0c540b7`, cargado desde el worktree, también da 10–17 ms. La diferencia está en cargar desde el worktree o desde el instalable. La comparación justa, instalable contra instalable, está en el §3c.

### 3c. Fluidez, instalable contra instalable (exp10 `0c540b7` frente a exp11 `2d82d3f`)
Mismo navegador y máquina, ejecuciones alternadas, 3 apoyos y 72 movimientos por ejecución (muestras pequeñas).

| Caso | Versión | Apoyo p50 (ms) | Movimiento p50/p95 | Levantamiento p50 | Tareas largas al dibujar | En reposo |
|---|---|---|---|---|---|---|
| Real (488) | exp10 | 8,2 · 11,7 · 23,6 | 13,9–14,7 / 14,8–15,3 | 43,3 · 43,5 · 62,4 | 1 (51–52 ms) | 0 |
| Real (488) | exp11 | 15,7 · 16,9 · 18,9 | 13,9–14,6 / 14,3–15,4 | 37,2 · 48,7 · 41,8 | 1 (53–56 ms) | 0 |
| 3000 | exp10 | 30,1 · 31,0 | 13,9 / 14,2–14,4 | 184,4 · 156,5 | 6 (189–191 ms) | 0 |
| 3000 | exp11 | 25,2 · 11,9 | 13,9 / 14,3 | 160,0 · 144,4 | 6 (161–175 ms) | 0 |

- **HECHO:** con 3000 acciones, exp11 es igual o mejor en todo.
- **HECHO:** con el proyecto real, movimiento, levantamiento, tareas largas y reposo son iguales. Los rangos del apoyo se solapan (8–24 frente a 16–19 ms), dentro de un fotograma.
- **HIPÓTESIS:** la dispersión del apoyo se debe a que coincide con el cálculo del documento oculto (lectura de la GPU en `getImageData`). Con 3 muestras no se puede atribuir una diferencia.
- **Estado final:** idéntico (instantánea, imagen por capa e historial). Con 3000 acciones el plan pasa de 3220 a 3351 operaciones, por diseño: plan base al agotar el presupuesto.

### 3d. EXP12 · Fallo intermitente S3b y restauración tras recargar (2026-11-14)
Batería nueva `tests/lab/capas-recarga.mjs` (casos A–F), sincronizada por estados y eventos: botones presentes, estado del lienzo, reloj de la página para la barrera de 2 s y registro de transiciones en la página. No usa esperas fijas.

**HECHOS:**
1. **Ruta y turno en Gartic real:** `/draw?N` corresponde a `turnNum` N−1. Evidencia: `research-tools/results/fidelity/real/e24-turnos-listo`, «/memory?2» con turnNum 1. El emisor (`urlTurn`) lo interpreta así.
2. **El arnés común no lo respeta:** usa `/draw?N` con `turnNum` N. Tras **cada** recarga, el emisor ve un cambio de turno fantasma N−1 → N (casos C, D y E: `turnos 1>2` en 19 de 19 recargas).
3. **Fallo de S3b capturado con registro:**
   - Capas se montó **dos veces** entre las dos pulsaciones de la restauración, sin remontaje del lienzo nativo.
   - La confirmación «¿Sustituir el actual?» desapareció y `boton('Sustituir')` devolvió `false`, cosa que el test no comprobaba.
   - No hubo restauración, y el fallo apareció 90 s después como «Nada que enviar».
4. **Con la ruta coherente (caso A):**
   - un solo montaje y ningún remontaje desde la recarga hasta terminar;
   - una sola restauración;
   - «Comprobar y reanudar» completa exactamente las 321;
   - S3 corregido: 5 de 5, y 2 de 2 en la batería final.
5. **Defecto del producto demostrado (caso B, reproducible siempre):**
   - Tras recargar sin restaurar, dibujar un trazo en el proyecto nuevo **sobrescribía el borrador guardado** (130 → 1 entradas). Con otra recarga, el dibujo se perdía.
   - En `exp11` B2 y B3 fallan; con la corrección pasan.

**HIPÓTESIS, no demostradas y sin cambio en el producto:**
- El segundo montaje viene del cambio de turno fantasma (remontaje por el vigía del turno o por el ciclo de vida del lienzo). No se reprodujo de forma aislada: en 13 recargas por eventos, 0 dobles montajes; con la instrumentación fina, S3 pasó 6 de 6.
- El emisor no publica su estado tras un mensaje de estado (`return` antes de `publish()`), pero el desfase medido entre `turnLog()` y `status()` fue de 0 ms (caso E). No se toca el emisor.

**Cambios:**
- **Producto (`capas-lienzo.js`):** si lo guardado es OTRO proyecto (no restaurado), la primera escritura lo conserva como `gltCapas:borrador-anterior`, en la misma operación. El panel ofrece «Restaurar borrador anterior»; al restaurarlo se intercambian, sin perder ninguno.
- **Pruebas:**
  - S3 usa la ruta coherente, condiciones de estado y comprueba cada pulsación;
  - `capas-recarga` cubre:
    - A: recarga y restauración únicas;
    - B: el dibujo no se borra;
    - C y D: controles con la ruta incoherente;
    - E: desfase medido;
    - F: cambio de turno legítimo con el borrador sin restaurar.

## 4. Protocolo de validación real progresiva (PENDIENTE DE AUTORIZACIÓN)
Partidas individuales en sala propia, un participante comprobado antes de START, con la guarda del laboratorio (1 partida, 1 envío, 0 READY):
1. **N = 400** (NORMAL, SLOW): álbum = plan en los 4 canales; lista del evento 9 completa.
2. **N ≈ 600** en OBRA MAESTRA (reloj detenido), con el permiso activado: álbum = plan.
3. **N ≈ 1190** (tu proyecto): álbum = plan base; medir la duración real y comprobar que el servidor devuelve la lista completa.
4. **N ≈ 2000–3000**, solo si 1–3 salen bien: lo mismo.
5. **Corte y recuperación en real:** detener hacia la mitad de un plan de ≥400, recargar (¿se conserva la sala?) y «Comprobar y reanudar»; repetir 3–5 veces para calibrar la barrera de 2 s (cero duplicados en el álbum).

Criterio de parada: cualquier diferencia de píxel, duplicado, operación ausente o READY detiene la escalada. Un fallo se analiza antes de pedir otra partida. Sin el paso 5 en real, la recuperación de publicaciones largas sigue **sin validar**.
