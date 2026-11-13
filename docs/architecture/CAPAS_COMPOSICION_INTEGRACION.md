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
