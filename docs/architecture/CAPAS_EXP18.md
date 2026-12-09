# EXP18 · Depuración: Skia Graphite, cancelación, recuperación y fluidez con miles de acciones (2026-12-08)

Rama `exp/glt-capas-exp18-depuracion`, sobre EXP17 (`da105a0`). **Sin partidas reales.**

**Sin cambios:**
- el plan B y el optimizador, el emisor y el protocolo;
- el límite de 1190, `VALIDACIONES_REALES` y la política de ráster exacto;
- la estable y `main`.

**Evidencia:**
- `research-tools/results/fidelity/exp18-graphite/`;
- laboratorio `laboratorio/fidelidad/graphite-determinismo.mjs`.

## Commits
| Commit | Contenido |
|---|---|
| `801cad1` | Cancelación ampliada (lápiz, táctil, ediciones durante el cálculo, muestreo cada 10 ms) y sonda del ráster con trabajo concurrente |
| `52b9e39` | Motivo claro cuando el ráster no es determinista (Skia Graphite) |
| `2e0cdfb` | R6 comprueba el plan exacto; C5 mide la fase de optimización |
| `0d63f58` | El panel y el detector no recalculan el plan entero en cada pulso |
| `93b434c` | El repintado del panel se aplaza al levantar el lápiz |
| `1288eee` | El borrador se guarda como texto JSON |
| `310e817` | Repintado incremental de la capa al terminar un trazo |
| `bd59585` | Con ráster no determinista, `validarComposicion` también da un único motivo (visto sobre el instalable) |
| `a8ae28b` | Pruebas: S6 intermitente (presupuesto), E3 con cambio de capa y fidelidad adversaria con el formato nuevo |

## 1. Skia Graphite bloquea la composición (hallazgo principal)
### HECHOS
- **Navegadores actualizados entre EXP17 y EXP18:** Chrome 157 → **159.0.8154.59** y Brave → **158.1.100.62** (Chromium 158).
  - Los dos usan Skia Graphite por defecto en este equipo (RTX 4080 SUPER, D3D11).
  - `chrome://gpu` muestra «Skia Backend: GraphiteDawnD3D11» y la nota «Graphite on NVIDIA GPUs».
  - La opción es `chrome://flags/#skia-graphite` («Default»); en Brave, `brave://flags/#skia-graphite` («Default (Enabled)»).
- **Efecto en la composición:** la sonda del documento oculto da `ea432544` y «no determinista» en **todos** los cálculos, también sin ninguna actividad en la página (`capas-raster-concurrencia.mjs --accion nada`). Toda composición queda bloqueada.
  - Es un fallo seguro: no publica nada inexacto. Pero deja la función inutilizable.
  - Con `--disable-features=SkiaGraphite` vuelve `0745481a` y el plan de 1190 queda «lista».
- **Graphite no es determinista con ningún método de GPU disponible** (`graphite-determinismo.mjs`). Con la misma lista de 1190 pintada varias veces:

  | Método | Resultado |
  |---|---|
  | Lienzo leído al final | ±1 en 3–22 px |
  | Lienzo leído en la misma tarea | ±1 en 7–13 px |
  | `OffscreenCanvas` | ±1 en 0–2 px |
  | `Worker` | ±1 en 1–7 px |
  | Ráster de CPU | Determinista, pero es otro ráster (`d8324fc3`) |

  Afecta también a trazos opacos. Brave 158 da lo mismo.
- **Primera hipótesis descartada:** que crear capas o lienzos durante el cálculo cambiara el ráster. El veredicto es el mismo con o sin trabajo en la página.

### HIPÓTESIS
- Graphite rasteriza los trayectos con un orden o una acumulación no deterministas (por ejemplo, el atlas de trayectos o el cálculo en GPU). No está demostrado.
- Cualquier persona que vea el álbum con Graphite verá variaciones de ±1 entre dos pinturas: con ese ráster, la «exactitud» no está definida.

### CAMBIO (`52b9e39`)
- **Antes,** el panel encadenaba causa y consecuencias: no determinista · cambió durante el cálculo · ráster sin validar…
- **Ahora** da un único motivo con la causa y el remedio: `chrome://flags/#skia-graphite` (en Brave, `brave://flags/#skia-graphite`) → «Disabled» y reiniciar.
- La política no cambia: sigue bloqueando igual.
- `bd59585`: lo mismo en `validarComposicion`, que añadía las consecuencias de fidelidad.

### Laboratorio
- Las regresiones de EXP18 se ejecutan con `GLT_LAB_FLAGS=--disable-features=SkiaGraphite`, solo en el perfil temporal del laboratorio.
- Las pruebas que miden el bloqueo de Graphite lo siguen comprobando a propósito.

### Decisión pendiente (del usuario)
Mantener el bloqueo con el aviso (estado actual) o estudiar un criterio con tolerancia acotada bajo Graphite. Este último cambiaría la política exacta y necesitaría una validación real autorizada.

## 2. Cancelación al dibujar (ampliación de la revisión de Codex)
`capas-cancelacion.mjs`:
- incorpora la entrada por lápiz y táctil por CDP, y deshacer, visibilidad, reordenar y cambiar de capa durante el cálculo;
- añade un **muestreo cada 10 ms**, que demuestra que el resultado de la huella vieja no se aplica ni un instante;
- el control de sensibilidad (C3, sin trazo) sí ve aplicarse el resultado de esa huella.

**Resultados:**
- todo en verde: centro, margen, panel, borrador y 3000, más deshacer, visibilidad, reordenar, capa, lápiz y táctil;
- el muestreo no ve ningún resultado viejo en ninguna variante.

**Notas:**
- **Reordenar funciona.** La precondición de Codex fallaba porque Subir y Bajar están en el menú plegado (no visibles).
- **C5 mide la fase** (`2e0cdfb`). Un cálculo completo de 3000 da plan base de 3,5 s y optimización de 35,8 s. Se reordena para provocar un cálculo nuevo y se traza a los 6,5 s: cancela en el mismo toque, 6/6.
- Las ediciones por el panel (reordenar, visibilidad) no cancelan el cálculo en curso: termina y se descarta por huella. Es correcto, solo gasta CPU fuera de la página.

## 3. Recuperación
- R6b (`2e0cdfb`): servidor más reenviado = plan exacto de 321, ids únicos (antes solo comprobaba que no hubiera colisiones). 3/3.

## 4. Fluidez con miles de acciones
**Medido** con un perfil de CPU por CDP durante 3 trazos de 25 puntos, 3000 acciones y una capa activa de 389. Los tiempos inclusivos están sumados en los 3 trazos:

| Función | Inicio | Final | Por qué |
|---|---:|---:|---|
| `planificar` (política) | 595 ms | 93–131 | Memoria por firma; modo `soloIncidencias` |
| `pintarPanel` | 421 | 21–56 | Su compatibilidad usa la memoria; aplazado al levantar el lápiz |
| `tick` (pulso) | 501 | 149–260 | Ya no recalcula el plan del panel |
| `persistir` (guardado) | 507 | 188–240 | Texto JSON: sin conversión de objeto ni doble serialización |
| `alCapturar` (síncrono al levantar) | 384 | **59–61** | Panel aplazado y repintado incremental |
| Tareas largas | 9, de 134–207 ms | **7, de 56–84 ms** | — |

### Cambios
1. **`planificarConMemoria` y `planificar({soloIncidencias})`** (`0d63f58`).
   - El panel y el detector solo leen las incidencias y el número de operaciones.
   - Sin copias de las operaciones, sin lista y sin huella; la geometría se compara con el objeto original, así que su memoria acierta entre pulsos.
   - Memoria por la firma del documento (la de EXP10), con el resultado congelado.
   - Núcleo 270/270, 10 pruebas nuevas: mismas incidencias y mismas operaciones que el plan completo en 4 documentos × 2 modos; memoria estable, invalidada al cambiar y congelada.
2. **Panel aplazado** (`93b434c`) a 250 ms sin trazo en curso, agrupando trazos. Solo es vista.
3. **Borrador como texto JSON** (`1288eee`).
   - `leerProyecto` acepta texto u objeto: los borradores anteriores y los importados siguen leyéndose.
   - Una versión anterior lo ignora sin perderlo: su primera escritura lo conserva como «borrador anterior».
   - Almacenamiento medido con 3000 acciones: 1,02 MB de 10 MB.
   - En `capas-validacion` P1 se analiza como objeto. Si no, las comillas escapadas ocultarían `"sid"` al patrón de privacidad.
4. **Repintado incremental** (`310e817`).
   - La operación nueva se pinta sobre la reconstrucción anterior, solo si la lista anterior es un prefijo (misma capa y documento).
   - Premisa comprobada en la página: prefijo más resto = todo de una vez, 0 canales en 5 cortes (real y 3000).
   - La huella de la capa en 11 pasos es idéntica a la del repintado completo en los 22 pasos.

### Pendiente
- Las tareas restantes (56–84 ms) son el pulso tras cada edición (`estadoEnvio`) y el guardado (forma canónica y huella de integridad).
- **Sin explicar (previo, cosmético):** tras un trazo, la capa visible difiere de reconstruirla en unos 30–90 px a ±1 con alfa bajo, fuera del trazo. Igual en las dos versiones. Sin efecto en lo publicado.

### Comparación con el arnés estándar
`capas-perfil-lienzo`, instalable EXP17 frente a EXP18, 3 ejecuciones alternadas, Graphite desactivado. Valores en ms, con los de cada ejecución entre corchetes:

| Caso | Versión | Apoyo p50 | Movimiento p50 | Levantamiento p50 | Tareas largas al dibujar |
|---|---|---|---|---|---|
| Real (488) | EXP17 | [12 · 15 · 18] | 13,9–14,0 | [42 · 43 · 49] | 1 (50–77) |
| Real (488) | EXP18 | [8 · 9 · 14] | 13,9 | [21 · 21 · 42] | 0–1 (79) |
| 3000 | EXP17 | [38 · 133 · 163] | 13,9–14,0 | [167 · 180 · 307] | 7–8 (185–247) |
| 3000 | EXP18 | **[12 · 12 · 13]** | 13,9 | **[14 · 21 · 29]** | **2 (62–69)** |

- **Misma entrada y mismo estado final** (instantánea, entradas, imagen de cada capa e historial) en las 6 parejas.
- En la tercera pareja de 3000, el resumen marca «NO» solo porque EXP17, más lento, aún no había terminado el plan al tomar el estado. Imagen, historial e instantánea son idénticos.
- Con 3000 acciones, los fotogramas por segundo al dibujar pasan de 78–85 a 122–132.

## 5. Regresiones (código final)
Todo con Graphite desactivado en el perfil del laboratorio:
- **Node:** 46/46; núcleo 271/271.
- **Vista:** 10/10; robustez 7/7.
- **Cancelación:**
  - C1–C4 6/6, 6/6, 4/4 y 6/6; C5 6/6;
  - deshacer, visibilidad, orden y capa, 5/5 cada una.
- **Primera apertura:** real y 3000, 5/5. En Brave (sin Graphite), 3/3 exactas y verificadas; un paso de lectura tardó 265 ms (pendiente).
- **Repintado incremental:** real y 3000, 4/4.
- **Recuperación:** R1–R7 9/9 (282 s) y R8 2/2.
- **Envío y edición:**
  - composición 17/17, detener 10/10, envío 21/21, interrupciones 8/8;
  - ilimitado 11/11, locales 22/22, validación 22/22, escala 5/5, borrador-turnos 5/5;
  - medida del almacenamiento 5/5.
- **Límites:** S3, S5, S6 y S7, 3/3 cada uno.
  - S6 fallaba de forma intermitente (también en EXP17) por el presupuesto de la prueba: 110 tramas al ritmo del protocolo, unas 3,4 tramas/s, en 40 s.
  - Corregido en `a8ae28b`: lote 2 con 60 s de margen.
- **Verificación** A, B, D y E 7/7; **recarga** A–F en verde.
- **Fidelidad adversaria:** F1 17/17, F4 23/23, F6 25/25 y F9 27/27 (copia con el formato nuevo).

## Sin validar
- Graphite en otras GPU.
- La espera por fotogramas antes de leer en la verificación de la vista: en Brave, una lectura tardó 265 ms (1 de 3).
- El lápiz físico.
- Cualquier partida real.

## Instalable
- `dist/glt-4.7.0-capas-composicion-exp18`, de `bd59585`: paquete 13/13.
- Sobre el paquete: vista 10/10, robustez 7/7 y repintado incremental (3000) 4/4.
- Con Graphite activo, un único motivo con el remedio.
