# Verificación automática de publicaciones con la lista del turno y el álbum (2026-11-14)

Rama `exp/glt-capas-escalable`, sobre EXP12/EXP13. Solo Gartic simulado: **0 partidas reales**.

GLT comprueba una publicación con lo que Gartic **ya** entrega. No hace solicitudes artificiales, no modifica el protocolo, no envía nada durante la verificación y no altera el motor de dibujo ni las operaciones nativas.

## 1. Auditoría: cómo llegaban los datos (antes de este cambio)
- **Lista del turno:** el emisor (`ws-protocol-main.js`, mundo de la página) aprende el estado del servidor (evento 2/11, `turnNum` + `draw`) en `learnServerState` → `learnBase`. Capas la lee con la orden de solo lectura `turnlog` y la concilia en el libro (EXP9). Una operación pasa a «verificada» cuando consta en esa lista. **Límite:** el servidor solo envía la lista del turno al entrar en él o al reconectar (recarga), no tras cada trazo. En una publicación sin cortes, nada llega a «verificada».
- **Álbum (evento 9):** **nadie lo leía.** Cada página llega como `42[2,9,{load?,type,user,data}]`: primero un marcador `load` y después la página con la lista `data` (medido en real: `gartic-servidor-real`, `research-tools/fidelity/real-album.mjs`). El diagnóstico decía «GLT no lee el álbum».

## 2. Diseño
| Pieza | Qué hace | Commit |
|---|---|---|
| Emisor | `learnAlbum`: captura **pasiva** del evento 9 entrante. Solo copia `data` (operaciones de dibujo válidas). Nunca copia `user` ni otros campos. Ignora las páginas `load`. Máximo 16 páginas y 4 M de números. Orden de solo lectura `album` con `rev` | `54bf4ab` |
| Contrato y adaptador | Validador de operaciones compartido con `turnlog`; `GLTStrokeProtocol.album()` | `54bf4ab` |
| Núcleo `verificacion.mjs` (puro) | `esperadoDeLibro`: lo publicado (operaciones con su id de Gartic, en orden), asociado a la instantánea y a la huella del plan. `compararLista`: cantidad, orden, contenido sin id, ausentes, duplicadas y ajenas. `paginaDe`: asociación por ids. `verificarPublicacion`: estados separados | `526dc24`, `009909f` |
| Documento oculto | `comparar`: pinta en plano sobre blanco, con el ráster validado del álbum y a 1516×848, la predicción del plan y la página. Devuelve solo recuentos (canales, píxeles, máximo). No hay trabajo pesado en la página | `0b53cec` |
| Capas | Verificador **fuera del lienzo**, cada 1,5 s y solo si hay una página nueva (`rev`). Usa el libro **guardado** (borrador y borrador anterior), así que funciona en el álbum, tras cambiar de turno y tras recargar. Guarda `gltCapas:verificacion` (compacto) y muestra la línea en el panel y en el diagnóstico exportado. Sin álbum, «No verificable» explícito | `263380e`, `7864719` |

### Estados (nunca se mezclan)
| Estado | Valores | Evidencia |
|---|---|---|
| Socket | `escrito` / `parcial` | Salió por el socket (transporte); no prueba que el servidor lo guardara |
| Lista | `confirmado` / `parcial` / `no-verificable` | Consta en la lista del turno del servidor (conciliación) |
| Álbum | `coincide` / `difiere` / `no-verificable` | Página del evento 9 asociada por ids |
| Píxeles | `identico` / `difiere` / `no-verificable` | RGBA a resolución nativa, sin tolerancia, frente a la predicción del plan |

**«No verificable» en lugar de un aprobado** cuando:
- no hay lista o no hay álbum;
- la página no contiene operaciones de esta publicación (otro jugador);
- la página trae elementos ilegibles;
- la página es demasiado grande;
- la comparación de píxeles no se pudo hacer.

### Diagnóstico y privacidad
- **Compacto (siempre):** huellas de lo esperado y de lo recibido, recuentos y hasta 10 ids de ejemplo por categoría.
- **Completo (opcional, depuración):** `gltCapas.verificacionCompleta: true` guarda las dos listas en `gltCapas:verificacion-datos`.
- **Nunca se guardan:** `user` (nombre, avatar, id) ni campos extra de la página, cookies, tokens o identificadores de sala. Comprobado en `capas-verificacion` (todos los casos) y en V11 (campos `user` y `tk`, también con la depuración activada).

## 3. Pruebas (Gartic simulado)
- **Núcleo `verificacion.test.mjs`, V1–V17:** completa, incompleta, duplicada, contenido distinto con id correcto, ajena, desorden, sin coincidencias, sin álbum, página ajena más la propia, RGBA de un canal, RGBA pendiente, lista confirmada, nada publicado, página demasiado grande, publicación parcial, asociación por ids y elementos ilegibles. Núcleo 251/251.
- **Integración `tests/lab/capas-verificacion.mjs` A–E** (publicación real de 321 en la extensión y álbum entregado por el servidor falso como Gartic, con `load` y `user` señuelo):

  | Caso | Escenario | Resultado |
  |---|---|---|
  | A | Álbum completo | Socket 321/321, álbum «coincide», RGBA «idéntico» (0 canales) |
  | B | 5 ausentes | «Difiere» (faltan 5); píxeles «difiere» |
  | C | Un canal en la última operación | «Difiere» (1 distinta); píxeles «difiere» (1 canal, 1 px, máximo 1) |
  | D | Recarga antes del álbum | Verifica desde el libro guardado: «coincide» |
  | E | Álbum de otro jugador | «No verificable» |

  En todos: sin «user» en lo guardado, ninguna trama enviada durante la verificación y 0 «listo».
- **Batería adversaria independiente (Codex)** `tests/lab/capas-verificacion-adversaria.mjs`, rama `exp/glt-capas-verificacion-revision` (`61aa23a` original, `f0b98be` correcciones del test): **V1–V12 en verde**. Cubre: lista completa e incompleta, duplicadas, contenido incorrecto, un canal visible y tapado (la lista difiere y los píxeles son idénticos), ausentes y ajenas, cambio de turno, evento 9 tardío, recarga antes del álbum y en la pantalla del álbum, sin álbum o ajeno, privacidad y páginas malformadas o enormes (más de 16 páginas, listas gigantes, `null`).

**Defectos hallados y corregidos (demostrados):**
1. Una página con entradas ilegibles daba «coincide» y «RGBA idéntico», un aprobado falso. Lo señaló Codex leyendo el código; se reprodujo en el núcleo (V17) y se corrigió en `009909f`.
2. Sin álbum no se mostraba ningún estado (V10). Corregido en `7864719`: «No verificable» explícito, y solo para la verificación de esta publicación.

## 4. Lo que esto NO demuestra
- Que el álbum **real** de Gartic entregue la página igual que el servidor falso. El formato está medido en real (2026-11-01, 2026-11-05), pero esta captura no se ha ejecutado contra Gartic real. Hace falta autorizar una partida: el paso 3 (1190) de `CAPAS_RUTA_VALIDACION_REAL.md` sirve, y con esta función la comparación queda automática.
- La «lista del turno» sigue sin llegar en una publicación sin cortes (comportamiento del servidor). La confirmación por lista solo existe tras reconectar o recargar.

## 5. Validación real controlada (2026-11-14, autorizada: 1 partida, 1 publicación)
Evidencia: `research-tools/results/fidelity/real/exp14-verificador-20261114-101447/` (`RESULTADO.md`, `verificacion-exp14.json`, `album-turnos.json`, `sesion.jsonl`). Instalable exp14 (`8bd8d70`), Chrome 157 del laboratorio, sala privada 1/14 jugadores, SLOW, SOLO DRAWING, envío automático desactivado, una pulsación de «Enviar ahora», sin recarga y sin «Listo» (el turno acabó por tiempo).

**HECHOS:**
- Publicación de 321 operaciones (instantánea `294b3172a5476848`, IDs 109726–110046).
- Evento 9 real: un marcador `load` y la página con 321 operaciones.
- Verificador:
  - socket «escrito» 321/321;
  - lista del turno «no-verificable» (no hubo reconexión);
  - álbum «coincide» (0 faltan, distintas, duplicadas, ajenas y desorden; huellas `adb45b92:321` iguales);
  - píxeles «idéntico» (0 canales, 0 px, máximo 0, en 1516×848).
- Comprobación independiente con `real-album.mjs`: turno 0 IDÉNTICO, 321/321.
- Privacidad y envíos:
  - ni el apodo ni ningún `user` aparecen en todo el almacenamiento de la extensión;
  - tras mostrar el álbum, la única trama saliente fue la del juego (código 23); 0 «Listo».

**VEREDICTO:** PASS de la verificación real de EXP14 con un plan de 321 operaciones en esta máquina.

**Sin probar en real:**
- la confirmación por lista del turno (necesita una reconexión);
- planes mayores, como el de 1190, que requiere otra autorización.

## 6. Validación real de 1190 operaciones (2026-11-14, autorizada: 1 partida)
Evidencia: `research-tools/results/fidelity/real/exp14-1190-20261114-112914/RESULTADO.md`, más `verificacion-exp14.json`, `comparacion-independiente.json`, `album-turnos.json`, `seguimiento.jsonl` y `sesion.jsonl`. Instalable exp14 (`8bd8d70`), OBRA MAESTRA, ILIMITADO_CONFIRMADO, sala 1/14, envío automático desactivado, permiso para más de 400 y un solo «Enviar ahora».

**HECHOS:**
- **Plan:** instantánea `ec33174046e3e041`; 1283 → **1190** (385 pinceles + 805 rectángulos, 24 omitidos); ráster `0745481a`.
- **Envío:** 1190 tramas, IDs 116976–118165 consecutivos y únicos, ≈172 s, sin incidencias de socket, turno ni reloj.
- **Álbum real (evento 9):** 1190 operaciones.
  - Verificador: álbum «coincide» (0 faltan, distintas, duplicadas y ajenas), píxeles «idéntico» (0 px, máximo 0).
  - `real-album.mjs`: IDÉNTICA 1190/1190.
  - Reconstrucción independiente:
    - **C = B (0 px)**;
    - C frente a A: 1082 px fuera de la zona (la diferencia conocida) y **0 dentro de la zona de los borradores**;
    - capa oculta: 0/67 operaciones en el álbum.
- **Privacidad:** sin el apodo ni `user` en el almacenamiento de la extensión.
- **Incidencia:** el «Listo» lo pulsó una entrada física de ratón (no las herramientas del laboratorio): «Listo (GLT)» más la confirmación de GLT, tras el envío completo. Una trama 15; ninguna automática.

**VEREDICTO:** PASS. Fidelidad exacta en real (RGBA, 0 px) para 1190 operaciones en esta máquina.

**Pendiente de decisión (no aplicado):** registrar esta validación en `VALIDACIONES_REALES` subiría el límite de seguridad a 1190 (`limiteSeguridadDe`). Es un cambio del producto: necesita un commit revisado y un instalable nuevo.

## 7. EXP15: registro de la validación de 1190 y límite de seguridad 400 → 1190 (2026-11-14)
- **Registro (`nucleo/envio.mjs`, `VALIDACIONES_REALES`):** tres entradas trazables (321, 353 y 1190), cada una con:
  - origen `gartic-real` y alcance `publicacion`;
  - commit probado y carpeta de evidencia del laboratorio real;
  - método y resultado exactos (álbum coincidente, 0 px, 0 faltan, 0 duplicadas, sin «Listo» automático).

  La de 1190 apunta a `research-tools/results/fidelity/real/exp14-1190-20261114-112914` (commit `8bd8d70`).
- **Límite de seguridad derivado:** es el mayor entre el prudencial inicial (400) y las validaciones **admisibles**, es decir, **1190**. Por encima de 1190 sigue haciendo falta el permiso experimental; 2000 y 3000 siguen siendo experimentales.
- **Sin cambios:**
  - `COMPOSICION.maxOps` (400), que es el umbral del optimizador y de su regla de prueba: no cambian los planes;
  - el límite técnico (4000), la persistencia, el tiempo, «Enviar ahora», «Detener envío» y «Listo».
- **Admisión estricta** (tras la revisión de Codex, `974794d`):
  - cada valor se lee una vez como propiedad de datos propia de un objeto congelado (sin getters ni herencia);
  - enteros seguros y fecha válida;
  - evidencia con sello `nombre-AAAAMMDD-HHMMSS` (sin `.` ni `..`);
  - método y resultado explícitos.

  Las entradas simuladas, de recuperación, con diferencias o malformadas no cuentan. El registro es una constante congelada: un volumen mayor solo puede subir el límite con un commit revisado, nunca de forma automática. La prueba Node K19 exige que cada carpeta de evidencia exista; el filtro puro no ve el disco.
- **Recuperación:** separada y **no validada** en real (`RECUPERACION_REAL`).
- **Veredicto:** «verificada» solo con el plan completo, álbum coincidente y RGBA idéntico. Una composición incompleta, aunque se libere su sufijo, es «parcial» (`bdccd37`).
- **Interfaz:**
  - el panel muestra «Límite de seguridad: 1190» y «Validado en Gartic real: 1190 operaciones (2026-11-14)»;
  - la línea de verificación termina con su resultado;
  - el aviso del permiso experimental aparece en cuanto se activa (`2c3c6d9`).
- **Pruebas:**
  - núcleo 259/259 (K1–K19 y V18–V19) y regresiones de la revisión 9/9;
  - Node 46/46;
  - laboratorio: escala 5/5 (1190 sin permiso, publicación completa), ruta 400 y 600, S3, S5, S6 y S7, composición 17/17, detener 10/10, envío 21/21, interrupciones 8/8, ilimitado 11/11, verificación A, C y E, y recarga A y B.
- **Revisión independiente:** `exp/glt-capas-exp15-revision`, `ed9d4eb` (informe de Codex con tres defectos reproducidos) y `801af1c` (seguimiento).
