# Capas · Publicación por composición (repintado multicapa) — integración experimental

Rama `exp/glt-capas-multicapa-integracion`, worktree `glt-capas-multicapa-wt`, base `e265acc` (`exp/glt-multicapa-publicacion`). Fecha: 2026-11-13. Solo pruebas locales: sin partidas, sin red y sin navegadores contra Gartic.

## 1. Qué hace

Con **Capas** y el ajuste nuevo **«Repintado multicapa (experimental)»** activados, ambos desactivados por defecto, GLT detecta este caso: en un turno vacío, el proyecto solo choca con la publicación ordinaria porque un borrador de una capa superior borraría lo que hay debajo. En ese caso publica la composición entera de una vez, como una lista **sin borradores**:

1. los trazos originales, en orden de capas;
2. los pinceles «predictores» elegidos por simulación;
3. rectángulos tipo 6 opacos, que corrigen exactamente la zona que cambian los borradores.

Es el método validado en Gartic real con el plan de 321 operaciones (`MULTICAPA_PUBLICACION.md` §10).

Sin el ajuste, la política es **idéntica** a la anterior (prueba C0/C11). Tampoco cambian las publicaciones ordinarias compatibles, ni el borrador dentro de una sola capa sin nada debajo (S3).

## 2. Arquitectura

| Pieza | Archivo | Papel |
|---|---|---|
| Planificador (ráster del álbum) | `Modulos/Lienzo/capas/repintado.mjs` → `capas-repintado.js` (generado) | Copia del optimizador validado (`laboratorio/multicapa/optimizador.mjs`). Solo cambia el envoltorio: `crearRepintado()` devuelve la API. Contexto 2D por defecto; lee los píxeles copiándolos a un lienzo auxiliar de CPU. |
| Composición (pura) | `nucleo/composicion.mjs` | Instantánea inmutable con huella, `necesitaComposicion`, `elegible`, `validarComposicion`, `planComposicion` y `continuacionComposicion`. |
| Libro | `nucleo/libro.mjs` | Registro de la composición: plan congelado, locales sintéticos `m<huella>:<k>`, entradas cubiertas y estado agregado. |
| Política | `nucleo/envio.mjs` | `estadoEnvio(…,usarComposicion,composicion)`: calcular, esperar, enviar, «no cabe», continuar. `marcarEnviadas` y `reanudable` conocen la composición. |
| Integrador | `capas/capas-lienzo.js` | Calcula sin trazo en curso, envía con el emisor existente y muestra estados sencillos. Permite exportar el diagnóstico. |

Separación mantenida:
- el pintor local (`painter.js`, sin cambios) y la composición editable por capas no se tocan;
- el planificador y su modelo del álbum viven en `repintado.mjs`;
- el emisor (`GLTStrokeProtocol.event`, sin cambios) recibe las mismas órdenes que el microlab usó en la prueba real: rectángulo como `shape` con `capas:true`; pincel como `start/move/end`, sin `move` si no hay puntos.

Flujo:
1. Cada edición cambia la huella de la instantánea.
2. La política pide `calcular-composicion`.
3. El integrador calcula cuando no hay trazo en curso y tras 0,9 s sin editar; si el turno aprieta, sin esperar.
4. El núcleo valida el plan.
5. Cuando el reloj lo exige, o con «Enviar ahora», se abre la composición en el libro y se envía.
6. Al terminar, las 130 entradas cubiertas quedan publicadas, sin borrar ni convertir nada del historial.

## 3. Reglas de fidelidad aplicadas

- **A. Aplanado sin borradores:** fuera de la zona, el plan debe ser idéntico a publicar sin borradores (`fueraIgualAPublicacionNormal`). No se corrigen los residuos de redondeo de 8 bits; en `speedpaintFail` son 253 px a 1 nivel de la vista por capas.
- **B. Error del borrador multicapa:** dentro de la zona, la predicción debe ser exacta (0 px). Si no, se bloquea con el motivo.
- **C. Error del modelo:** el plan del producto reproduce byte a byte el validado. Su predicción coincide con el ráster real del álbum de 321 (0 px RGBA).
- **D. Plataforma:** validado en una sola máquina (Chrome 157, D3D11, NVIDIA). Las 747 posiciones de la zona sin rectángulo dependen del pincel del equipo que mira el álbum.
- Tolerancia 1: no habilitada (el plan exige `tol 0`).

## 4. Comparación con el plan validado de 321

| | Laboratorio (real) | Producto |
|---|---|---|
| Plan desde el documento | 321 ops, SHA-256 `00926161…` | **idéntico byte a byte** (R1) |
| Plan desde la instantánea del integrador | — | **idéntico** (R2) |
| Calculado dentro de la extensión (integración) | — | 321 ops, zona 0 px, ≈2,9 s (A1/A5) |
| Predicción frente al álbum real | 0 px | **0 px RGBA** (R5) |
| Enviado (Gartic simulado) | 321 `d:1` (real) | 321 `d:1` idénticas al plan, en orden, ids consecutivos (C1/C2) |

## 5. Pruebas (todas locales)

| Batería | Resultado |
|---|---|
| `tests/capas-nucleo/todas.mjs` (102 anteriores + 43 de composición) | **145/145** |
| `tests/lab/capas-composicion-modelo.mjs` (Chrome sin ventana, sin red) | **21/21** (14 s) |
| `tests/lab/capas-composicion.mjs` (extensión real + Gartic simulado) | **17/17** (114 s) |
| `tests/*.cjs` y `tests/*.js` | **45/45** (incluye `capas-nucleo-regression`, actualizada a 145/145) |
| `tests/lab/capas-envio.mjs` | **21/21** |
| `tests/lab/capas-locales.mjs` | **22/22** |
| `tests/lab/capas-envio-interrupciones.mjs` | 7/8. **K1 falla igual en la base e265acc** (fallo previo, no regresión; sin tocar) |

Casos cubiertos:
- **Proyectos:**
  - `speedpaintFail`: composición;
  - `DibujoSpeedPainttesting` y `testborradorColor`: sin borradores, siguen por el camino ordinario sin cambios.
- **Sintéticos:**
  - admitidos y exactos en la zona: dos capas, tres capas, borrados múltiples, degradado, trazos semitransparentes y capa oculta (con aviso);
  - borrador dentro de una sola capa: camino ordinario;
  - huella y plan: cambian al reordenar; deshacer y rehacer devuelve la misma huella y el mismo plan;
  - bloqueados: opacidad de capa, formas, lazo y relleno, más de 24 borradores, libro con algo enviado y heredado.
- **Envío:**
  - completo, con doble clic y reintento rechazados;
  - corte a mitad, corte de socket con «incierta» y recarga (exportar e importar el libro);
  - continuación solo del sufijo congelado y sin duplicados;
  - tiempo insuficiente, sin reloj (C), envío automático desactivado y edición después de calcular;
  - composición de otro turno, continuación que no coincide con el plan, libro dañado y plan ordinario con entradas cubiertas.

**No ejecutadas** (larga duración, sin autorización): `run-fixtures` completo, `run-plan` (Chrome 9223) y Night Lab.

## 6. Seguridad del libro

- La composición solo se abre en un libro vacío: nada enviado ni intentado en el turno.
- Las 130 entradas cubiertas toman el **estado agregado** de la composición. Desde el primer momento cuentan como enviadas o intentadas: el integrador no deja deshacerlas ni vaciarlas, la política no las vuelve a planificar y las capas que las contienen no se mueven ni se eliminan.
- Por operación se registra:
  - el índice en el plan, la huella del plan (`m<huella>:<k>`) y el turno;
  - la referencia única y el contenido;
  - el id real de Gartic (`idGartic`) y los paquetes con su etapa (`scheduled`, `written`, `cancelled`);
  - el estado: planificada → encolada → escrita (transporte) → verificada (lista del servidor). Además: cancelada, no enviada, incierta, ausente o parcial.
- «Escrita» nunca se presenta como publicada: el panel dice «enviada a nivel de transporte · álbum no verificado».
- La identidad de la ronda y la sesión se comprueba con el libro de la página, el número de turno, las rondas terminadas y el socket capturado (`motivoParada`). Al importar, se compara cada operación entregada con la lista del servidor (`identidadLibro`).

## 7. Interrupciones

- Se detiene y no alimenta más ante: cambio de turno o de ronda, socket (cerrado, otro o reconectado), resincronización, salida de `/draw`, desactivación de Lienzo o Capas y anomalías del libro. Lo encolado se cancela con la orden existente. Lo escrito se conserva con su id.
- **Nunca** se reenvía lo anterior ni se reinicia la composición.
- Continuar exige **siempre** la lista del servidor («Comprobar y reanudar»):
  - se concilia: lo presente queda verificado y lo ausente o no escrito se libera;
  - solo si lo pendiente es un **sufijo** se envía ese sufijo del plan **congelado**;
  - si no cabe en el tiempo restante, no se continúa y se informa.
- Después de una recarga, lo encolado pasa a «incierta». Solo se resuelve con la lista del servidor.
- Tiempo:
  - la composición se envía entera y exige reloj A/B (partida individual con velocidad conocida);
  - empieza cuando restante − margen ≤ duración × 1,5 + 3 s;
  - no se inicia si queda menos que duración × 1,2 + 3 s + margen.

## 8. Bloqueos que se conservan

- Sin el ajuste, todo es como antes. El borrador entre capas sigue bloqueado en la publicación ordinaria.
- Con el ajuste, se bloquea con su motivo:
  - opacidad de capa < 100 %;
  - formas geométricas, lazo y relleno;
  - más de 24 borradores o más de 400 operaciones;
  - turno con heredado o fondo, o con algo ya enviado (no hay segunda composición);
  - modo distinto de estándar;
  - sin reloj fiable o sin tiempo;
  - predicción no exacta en la zona.
- Un borrador nuevo sobre lo ya publicado sigue bloqueado.
- READY o «Listo»: este módulo nunca los envía. El emisor, el publicador normal, `painter.js`, `turn-render.js`, Core y la estable no se han modificado.

## 9. Riesgos pendientes

1. **Ráster de otro equipo:** solo medido en esta máquina.
2. **Bloqueo del hilo:** el cálculo bloquea la página unos 2–3 s con `speedpaintFail`. Solo se lanza sin trazo en curso, pero puede notarse si el usuario retoma el dibujo justo entonces. No probado con proyectos mayores (máximo 24 borradores).
3. **Edición continua:** si el usuario edita sin pausa hasta el plazo, el cálculo se retrasa. Cerca del final se calcula sin esperar la pausa, pero puede no caber («no cabe»: no se envía).
4. **Lo dibujado durante el envío en capas inferiores** queda «no se enviará» (aviso existente).
5. **Sin validar en real:** la integración en sí (extensión con Capas, cálculo en la página y envío). Solo lo está el plan que produce. El fallo previo K1 (recarga con todo enviado) es ajeno a este cambio.
6. Cerrar la ventana del panel no detiene el envío (es del gestor de ventanas). No se ha probado de forma específica.

## 10. Prueba manual (después, con autorización)

1. Instalar `dist/glt-4.7.0-capas-composicion-exp1` en el perfil de laboratorio.
2. En Core, activar «Capas» y «Repintado multicapa (experimental)».
3. Sala privada propia, una sola persona, NORMAL, SLOW (300 s).
4. En el panel de Capas: «Más» → «Importar JSON…» → `speedpaintFail.json` → «Usar importado» (dos pulsaciones).
5. Esperar «Composición: 321 operaciones · ≈45 s». No pulsar «Listo».
6. Esperar al envío automático (unos 100 s antes del final) o pulsar «Enviar ahora».
7. Al acabar: «Composición enviada a nivel de transporte (321 operaciones) · álbum no verificado».
8. Exportar el diagnóstico («Más» → «Exportar diagnóstico de composición») y comparar el álbum con `research-tools/fidelity/multicapa-analisis-321.mjs`.

## 11. Diagnóstico del FAIL de 836 operaciones (2026-11-13, solo local)

Diagnóstico recibido: `glt-capas-composicion-turno0-2026-11-130643.json`, generado en el navegador del usuario, no en el laboratorio: no hay ninguna sesión del laboratorio a esa hora. Resultado: 836 operaciones (120 pinceles, 716 rectángulos), diez «ninguno», zona de 1655 px, fuera de la zona distinto de la publicación normal, 753 px a ≤ 2 de la vista por capas y 1216 ms. Bloqueado y sin envío.

**HECHOS OBSERVADOS**
- **Entrada idéntica.** La instantánea del diagnóstico (`294b3172a5476848`) es la misma que calcula la prueba local desde `speedpaintFail.json`. La huella cubre turno, ids y orden de capas, visibilidad, opacidad, las 130 operaciones normalizadas (120 pinceles y 10 borradores) y las 130 entradas. La importación conserva todo lo que usan los predictores: puntos, grosor y color de cada borrador, y orden. No es un problema de normalización ni de importación.
- **Configuración idéntica:** `tol 0`, `modo 'elegido'`, `soloZona 'cambios'`, el mismo código.
- **El ráster no fue determinista en ese navegador.** Con los diez «ninguno», el plan base y la «publicación sin borradores» son la misma lista pintada dos veces. Los rectángulos solo van dentro de la zona. Que difieran fuera de la zona implica que el mismo dibujo dio píxeles distintos. Eso explica la zona mayor (1655 frente a 1151) y que ningún predictor mejorara el total.
- **El plan depende del ráster.** Misma instantánea y misma configuración, en Chrome 157 sin ventana:

| Ráster | Huella de la sonda | Plan | Determinista | Validación (antes, 035dfa6) | Validación (después) |
|---|---|---|---|---|---|
| Lienzo 2D acelerado (Ganesh, el del álbum validado) | `0745481a` | **321** | sí | aceptado | **aceptado** |
| Sin acelerar o `--disable-gpu` | `d8324fc3` | 353 | sí | **aceptado (defecto)** | bloqueado: ráster sin validar |
| `--enable-features=SkiaGraphite` | `ea432544` | 267–281 | **no** (3–6 bytes) | bloqueado solo por azar | bloqueado: ráster sin validar |

- Con 0, 40, 120 y 250 lienzos vivos en la página sale siempre 321: no es la presión de lienzos.
- Las simulaciones de un cambio a CPU a mitad del cálculo y de ruido en las lecturas no reproducen la firma de 836.

**HIPÓTESIS (respaldada, no demostrada en el equipo del usuario)**
El navegador del usuario pintaba el lienzo 2D con un backend distinto del validado, probablemente Skia Graphite, que Chrome activa por experimento de campo en perfiles normales. Ese backend coincide en el tiempo (más rápido), en la falta de determinismo y en el bloqueo por la fidelidad fuera de la zona. El 836 exacto no se ha reproducido: depende de su GPU y de su backend. Se confirmaría con `chrome://gpu` («Skia Backend») o con el diagnóstico nuevo, que ahora incluye navegador, GPU y sonda.

**Defecto corregido (514e46c)**
- La validación solo comprobaba la coherencia interna. Con un ráster determinista pero distinto del validado (lienzo sin acelerar), el plan de 353 **se aceptaba y se habría enviado**. Con Graphite, una ejecución que saliera determinista también podía colarse.
- Ahora el cálculo hace una **sonda del ráster** antes y después del plan: figura fija, determinismo, modo y el propio dibujo pintado dos veces. El plan solo se acepta con la huella del ráster validado en el álbum real (`0745481a`) y estable durante el cálculo. Si no, queda bloqueado con el motivo.
- No se ha tocado el algoritmo (el plan sigue siendo idéntico byte a byte), ni el límite de 400, ni la validación de fidelidad.
- El diagnóstico exporta ahora el plan calculado aunque esté bloqueado, el navegador, la GPU y la sonda.

**Pruebas antes y después**
- Antes (035dfa6): sin acelerar, 353 aceptado; con Graphite, bloqueado solo por la fidelidad.
- Después:
  - `capas-composicion-modelo` 25/25: R7 (ráster validado), R8 (sin sonda, rechazado) y X (sin acelerar y Graphite: misma instantánea, bloqueado por el ráster);
  - núcleo 151/151 (V1–V6 de `validarRaster`);
  - integración con la extensión real 17/17 (la sonda reconoce `0745481a` dentro de la extensión; 321);
  - regresiones de Capas en PASS;
  - diagnóstico reproducible: `tests/lab/capas-composicion-raster.mjs [--vivos …] [--flags …]`.

**Consecuencia**
La composición solo se publica en un navegador cuyo ráster sea el validado. En el navegador del usuario quedará bloqueada con el motivo «ráster sin validar» hasta medir y validar ese ráster en un álbum real. No se fuerza el 321.

## 12. Ráster de CPU en el Chrome del usuario (2026-11-13, solo local; sin cambios en el producto)

Diagnóstico exp2 del usuario (`glt-capas-composicion-turno0-2026-11-130702.json`): Chrome 157 en Windows, sonda `0e22b66d` determinista en modo «cpu», estable antes y después; instantánea `294b3172a5476848`; 836 operaciones; bloqueado; 0 enviadas.

**HECHOS OBSERVADOS**
- **No es Graphite.** La hipótesis del §11 queda descartada para este caso.
- **El código de GLT no fuerza el ráster de CPU:**
  - los lienzos del planificador se crean con `getContext('2d')`, sin opciones;
  - solo el lector auxiliar usa `willReadFrequently`, y por diseño;
  - dentro de la extensión real (Gartic simulado, con Capas montado) la sonda da el ráster validado `0745481a` (integración A1);
  - la aceleración se decide por lienzo y por navegador; ninguna opción de GLT puede desactivar la GPU de la página.
- El Chrome personal en marcha no tiene opciones gráficas en su línea de órdenes y tiene proceso GPU. La GPU es la RTX 4080, y también hay adaptadores virtuales: «Virtual Desktop Monitor» y «Meta Virtual Monitor».
- `gpu: null` en el diagnóstico **no prueba** que no haya WebGL: la exportación da `null` también si el navegador oculta el adaptador. Desde la página de diagnóstico se distinguen ambos casos.
- **Tu CPU no es mi CPU.** Todas las CPU que produzco en esta máquina (lienzo sin acelerar, sin GPU, sin SwiftShader) dan `d8324fc3` y un plan de 353 coherente (fuera de la zona igual). La del usuario da `0e22b66d`, 836 y fuera de la zona distinto. La diferencia no se reproduce con opciones de Chrome.
- **Un worker con OffscreenCanvas usa el mismo ráster que el hilo principal** en todos los modos medidos (validado, CPU y Graphite): no es una vía para obtener otro ráster.

**HIPÓTESIS (sin confirmar; las decide la página de diagnóstico)**
1. El navegador altera las lecturas de píxeles (protección contra huellas). Encajaría con las diferencias dispersas de 1–2 niveles y con «fuera de la zona distinto» aun con dibujo determinista.
2. El Chrome del usuario tiene la aceleración del lienzo deshabilitada para esa sesión: GPU caída o lista de bloqueo, posiblemente relacionada con los adaptadores virtuales de VR. En ese caso, «Canvas: Software only» en `chrome://gpu`.

**Herramienta**
- `node tests/lab/diagnostico-raster.mjs` genera una página autocontenida (`dist/diagnostico-raster-glt.html`): sin red, sin Gartic y sin la extensión.
- Mide la lectura exacta de un rectángulo sólido, WebGL (y si el adaptador está oculto), el determinismo, la sonda en el hilo principal y en un worker, y el planificador completo sobre `speedpaintFail`.
- Con `--probar [flags]` se ejecuta en Chrome sin ventana. Resultados locales: por defecto, 321 aceptado; sin acelerar o sin GPU, 353 bloqueado (CPU); Graphite, 270 bloqueado.

**Límites demostrados**
- No hay API para exigir un lienzo 2D acelerado: `getContext('2d')` y `{willReadFrequently:false}` son peticiones, y el navegador decide.
- OffscreenCanvas en un worker hereda el mismo estado.
- Un documento fuera de pantalla de la extensión estaría en el mismo navegador y con la misma GPU (no medido).
- Lo único fiable es **verificar** (la sonda), no pedir.

**Alternativas**

| Alternativa | Viable | Riesgo |
|---|---|---|
| A. Pedir o forzar el lienzo acelerado desde JS | No se puede garantizar | Una petición no es una aceleración verificada |
| B. Ráster aislado (worker, OffscreenCanvas, documento fuera de pantalla) | Mismo estado del navegador | No aporta nada si el navegador pinta en CPU o altera las lecturas |
| C. Ráster propio en JS (independiente del motor) | Reproducible en cualquier equipo | No reproduce exactamente el ráster del álbum; los bordes del pincel difieren hasta 84 niveles entre GPU y CPU; exigiría otra validación en real |
| D. Plan calculado en un entorno con el ráster validado y adjuntado al proyecto (huella de instantánea y del ráster); el equipo del usuario solo lo verifica y lo envía | Sí, sin opciones gráficas | Solo para proyectos preparados con antelación; no sirve para dibujo en directo |
| E. Validar en un álbum real el ráster del usuario y añadir su huella | Sí, si es determinista y sus lecturas son exactas | El plan sería exacto solo para quien vea el álbum con ese mismo ráster |

**Recomendación**
1. Que el usuario abra la página en su Chrome (ventana normal y, si la usa para Gartic, de incógnito) y revise `chrome://gpu` («Canvas» y los problemas detectados).
2. Si las lecturas están alteradas: mantener el bloqueo (ninguna predicción por píxeles es fiable). Añadir esa prueba a la sonda del producto para dar el motivo exacto.
3. Si es un ráster de CPU estable con lecturas exactas: decidir entre D (plan preparado) y E (validar ese ráster en real).
4. En ningún caso aceptar huellas desconocidas ni el plan de 836.

## 13. Causa raíz confirmada: Brave Shields altera las lecturas del lienzo en las webs (2026-11-13, solo local)

Informe del usuario, en el mismo Brave y con el mismo proyecto (instantánea `294b3172a5476848`):
- página local: ráster `0745481a`, plan 321, PASS;
- dentro de Gartic: `b010c5d0`, «acelerado y determinista», 786 operaciones con 0 predictores, FAIL.

El «Chrome 157» de los diagnósticos anteriores era Brave: Brave usa el mismo agente de usuario.

**HECHOS OBSERVADOS** (`tests/lab/capas-raster-ab.mjs`: Brave y Chrome con perfil temporal, sin ventana y sin red; el navegador solo resuelve `glt-prueba.test` y `127.0.0.1`). Misma instantánea, mismo planificador y misma sonda; cambia una sola variable, el contexto:

| Brave | Rectángulo sólido (px alterados) | Fuera de una diferencia de 20×20 (px distintos) | Sonda | Plan |
|---|---:|---:|---|---|
| Archivo local | 0 | 0 | `0745481a` | **321** aceptado |
| `http://127.0.0.1` (página) | 224–232 | 508–533 | `bf4e03d2` / `51ba1336` | 796–798 |
| `http://glt-prueba.test` (página) | 238–250 | 470–541 | `9881579e` / `9cc7090c` | 811–812 |
| Mismo sitio, content script (como GLT en Gartic) | igual que la página del sitio | igual | igual | igual |
| Página de la extensión | 0 | 0 | `0745481a` | **321** aceptado |
| Documento oculto de la extensión (`chrome.offscreen`) | 0 | 0 | `0745481a` | **321** aceptado |

En Chrome, todos los orígenes leen exacto y dan 321 (control).

- **Causa:** en cualquier web, Brave altera `getImageData` con su protección contra huellas digitales (*farbling* de Shields).
  - El ruido es determinista, distinto por sitio y por sesión (las huellas cambiaron entre dos ejecuciones) y **dependiente del contenido**: un cambio en una esquina altera lecturas en todo el lienzo.
  - El ráster real es el validado. Lo que falla es la **lectura**: la zona crece, ningún predictor «mejora» y «fuera de la zona» no coincide (786–836 operaciones).
  - Coincide con los tres diagnósticos del usuario: `b010c5d0`, `0e22b66d` y el primero.
- **La sonda anterior no lo distinguía:** el ruido es determinista, así que pasaba por «determinista», y el «modo» se calcula con lecturas. Bloqueaba solo por la huella desconocida, con un motivo engañoso.
- Respuestas a las preguntas 1–8:
  - documento, dimensiones, opciones y orden de inicialización: no influyen (misma instantánea y mismo código; el content script se comporta como la propia página del sitio);
  - proceso y backend: el mismo (la página local y la de la extensión dan el ráster validado en el mismo navegador);
  - otros lienzos, WebGL o características gráficas de Gartic: no hacen falta para reproducirlo (sitio vacío);
  - la sonda sí caracterizaba el contexto del planificador: el mismo, con las mismas lecturas alteradas.

**Corrección mínima**
- La sonda comprueba la **integridad de las lecturas**: un color sólido debe leerse exacto en un lienzo por defecto y en uno de CPU, y dos dibujos que solo difieren en una esquina deben leerse iguales fuera de ella.
- `validarRaster` bloquea con el motivo verdadero, en primer lugar: «el navegador altera las lecturas de píxeles en esta página (protección contra huellas, p. ej. Brave Shields)». Bloquea aunque la huella coincidiera con la validada.
- Sin cambios en el algoritmo, el límite de 400, la validación de fidelidad, la lista de huellas ni el bloqueo.

**Pruebas**
- Núcleo 154/154: V7–V9 (lecturas alteradas, alteradas con huella validada y sonda sin comprobación de lecturas).
- `capas-raster-ab`: Brave 12/12 y Chrome 7/7.
- Modelo 25/25; integración con la extensión real 17/17; regresiones de Capas en PASS.

**Recomendación (no implementada: añade un permiso y mensajería con el service worker)**
- Calcular el plan en un **documento oculto de la extensión** (`chrome.offscreen`). Medido en Brave: lecturas exactas, ráster validado y 321 aceptado. Funciona con Shields activados y sin pedir cambios al usuario.
- Requiere:
  - el permiso `offscreen`;
  - un mensaje validado (remitente = esta extensión y una pestaña de garticphone.com; operación «planificar»; instantánea con límites de tamaño y forma);
  - devolver plan y sonda;
  - que la sonda siga ejecutándose en ese documento (la composición solo se acepta con lecturas exactas y la huella validada).
- Mientras tanto, la alternativa para el usuario es desactivar en Shields la protección contra huellas solo para garticphone.com. Es un ajuste normal del sitio y reversible, pero rebaja esa protección.

## 14. Servicio oculto implementado (2026-11-13, solo local)

La recomendación del §13 está implementada: el plan se calcula en un documento oculto de la extensión (`chrome.offscreen`) a través del service worker, con mensajería validada. Arquitectura, seguridad, pruebas (Chrome, Brave con y sin Shields, ráster de CPU y Skia Graphite), problemas restantes y protocolo mínimo para una prueba real: [CAPAS_SERVICIO_OCULTO.md](CAPAS_SERVICIO_OCULTO.md). Ilustración de prueba por capas: [CAPAS_ILUSTRACION_PRUEBA.md](CAPAS_ILUSTRACION_PRUEBA.md).

Lo que queda sin efecto de los apartados anteriores: el cálculo ya no bloquea la página (§9.2) y `capas-repintado.js` ya no se inyecta en Gartic. Los §1–§8 siguen vigentes salvo «calcula en la página»: calcula el documento oculto y valida la página.
