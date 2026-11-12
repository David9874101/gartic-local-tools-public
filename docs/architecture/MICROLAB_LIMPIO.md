# Laboratorio de microparches: reconstrucción independiente (2026-11-11)

Rama `exp/glt-microlab-limpio`, worktree `glt-microlab-wt`, base **`5ed39c1`**.
Instalable: `dist/glt-4.7.0-microlab-limpio-exp1`.
Evidencia real: `research-tools/results/fidelity/real/microlab-limpio-20261111-232141/`.

Las ramas exp1–exp8, sus commits, informes, evidencias e instalables **no se han modificado**. Quedan archivados como historia.

## 1. Diagnóstico de las revisiones anteriores (HECHOS)

| Rev. | Commit | Qué añadió |
|---|---|---|
| exp1 | 86ef237 | Muestreo del borrador y `prueba-muestreo.js` (8 microparches) dentro del panel de Capas |
| exp2 | c2e167d | Vista previa y exportación |
| exp3 | b6b1bfe | Confirmación manual en lugar de detector de participantes |
| exp4 | 734cd88 | UX con diálogo |
| exp5 | 47e1471 | Diagnóstico de tiempo insuficiente frente a desconocido |
| exp6 | 1495ddd | Auditoría y JSON por guarda; marca de intento por perfil |
| — | c7471b0 | Reproduce los bloqueos sin corrección |
| exp7 | fc4eb2e | Cierre |
| exp8 | 98cbf06 / 91bd49c | Observador de los ajustes 18/26 y prueba real PASS |

Problemas estructurales de esa cadena:
- La prueba vivía **dentro de Capas**, con sus estados, su libro, la restauración de borradores y la reserva de proyecto. Un turno «vacío» dependía de contadores de Capas (`historial`, `libro`, `operacionesRegistradas`), no de lo que hay en el lienzo ni en el servidor.
- El intento se guardaba **por perfil** en `chrome.storage`. Se reservaba después del preflight y antes de la primera orden: un envío que se interrumpía dejaba el perfil sin intento, y no se restablecía.
  - HIPÓTESIS: por eso aparecen tantas copias nuevas en `dist/` (exp2…exp8).
- Cada revisión añadió capas de diagnóstico sobre las anteriores (`diagnostico`, `diagnosticoFinal`, `observacionActual`, `diagnosticoTiempoFinal`…).
  - exp8 sí corrigió `speed=null` (ajustes 18/26).
  - Seguían sin corregir el inicio del turno heredado de otra partida y el libro conservado por número de turno.

## 2. Componentes conservados y descartados

**Conservados (reutilizados, sin crear otro emisor, canal ni gestor):**
- emisor `GLTStrokeProtocol.event` (forma tipo 6 con `capas:true`, que no entra en la resincronización automática);
- canal de despacho (`GLTProtocolChannel` `dispatch`);
- reloj del emisor (`status().reloj`) y duración del turno de `capas/nucleo/reloj.mjs`;
- `GLTTurnRender` para la vista previa;
- `GLTCore.windows` (ventana, tema, colisiones) y `details.glt-core-addon`;
- `GLTNativeCanvas.registerFeature`, que libera todo con `api.signal`.

**Del trabajo anterior se conservan solo los hechos:**
- el plan de 8 formas validado en real;
- el ajuste 18 transmite la velocidad;
- el estado de la sala llega por XHR antes del WebSocket.

**Descartados:**
- la integración en el panel de Capas;
- la marca de intento por perfil;
- el muestreo y repintado (`ab369fa`, `86ef237`), que no hacen falta aquí; Capas queda como en `5ed39c1`, salvo la verificación de identidad del libro (`a2cc274`);
- los diagnósticos duplicados.

Base `5ed39c1`: último cambio de producto de Capas y envío. `19ebbae` solo añade laboratorio y documentos; desde `ab369fa` empiezan el repintado y la cadena del laboratorio.

## 3. Implementación nueva

| Archivo | Qué hace |
|---|---|
| `Modulos/Lienzo/microlab/microlab-nucleo.js` | Núcleo puro: plan, `reloj()` desglosado, 11 `guardas()` con su valor y `transmitir()` en serie con parada |
| `Modulos/Lienzo/microlab/microlab.js` | Sección de Core (desactivada por defecto) y ventana del gestor de Core: vista previa, «Enviar 8 microparches», confirmación, estado y «Exportar resultado» |

Guardas, todas a partir de hechos comprobables:
- origen;
- sesión: un envío por carga de página, consumido con la primera orden entregada; un preflight bloqueado no lo consume;
- turno;
- socket: uno, abierto y con la ronda;
- modo: sin SECRETO, referencia, fondo ni heredado, con el estado del servidor;
- vacío: la lista del servidor del turno tiene 0 operaciones, **los píxeles de los lienzos no tienen tinta** y Capas está inactivo;
- cola y resincronización;
- 1516×848 ×1;
- pestaña visible;
- tiempo;
- declaración del usuario (privada en solitario y Normal).

Transmisión:
- espera la escritura de cada forma antes de enviar la siguiente;
- se detiene ante un cambio de turno, ronda, socket, escala o visibilidad, al agotar 12 s, si el turno baja de 5 s, ante una cancelación o duplicación del emisor, o al desactivarse;
- clics dobles: `enCurso` se fija de forma síncrona;
- nunca envía READY ni pulsa Listo.

## 4. Causa del tiempo restante 0 con speed 3

**HECHO (JSON del usuario, `glt-microparches-manual (5).json`):**
- `pantalla=draw`, `speed=3` («ajuste 18 enviado»), `origen=evento`, `inicio=15385,7 ms`, restante 0.
- Un turno de 75 s todavía en `draw` no puede llevar más de 75 s: **el inicio no era el del turno visible**.

**MECANISMO (demostrado en vm):**
- `noteClock` solo anotaba el inicio si cambiaba el **número** de turno, y toda partida empieza en el turno 0.
- Una segunda partida en la misma página heredaba el inicio de la primera.
- `tests/microlab-reloj-regression.cjs` con la carpeta de exp8 reproduce `inicio 15385,7` en la partida 2; con la rama nueva da su propio inicio.

**HIPÓTESIS:**
- Que el usuario jugara dos partidas en la misma página.
- Un estado con `turnNum` recibido en el vestíbulo produciría lo mismo. La comprobación de llegada lo detecta como «contradictorio».

**Corrección (`ws-protocol-main.js`, solo lectura):**
- el inicio pertenece a la ronda (`roundsEnded`) y se olvida al tocar ajustes;
- se anota la llegada a la ronda y si la página se cargó ya dentro de ella (`llegadaCarga`).

El laboratorio distingue inicio, duración, transcurrido y restante:
- **desconocido:** sin velocidad o con reloj condicionado; nunca se trata como ilimitado;
- **contradictorio:** página cargada en el turno, llegada a más de 10 s del inicio o turno vencido;
- **insuficiente:** menos de 20 s.

**Real (esta prueba):** evento 11 en `106255,1` y llegada a `/draw` en `106288,3`, es decir, 33 ms después. El orden evento→ruta se observó una vez; la comprobación acepta cualquiera de los dos dentro de 10 s.

## 5. Conflictos del historial (libro importado)

**HECHO (código):** `sustituir()` conservaba el libro de un proyecto importado o restaurado si su número de turno coincidía. Como toda partida empieza en el turno 0, un borrador de otra partida podía traer `historial=1/libro=1` a un turno limpio.

**Corrección (`capas-lienzo.js`):**
- lo entregado (id de Gartic y contenido) tiene que constar en la lista del servidor del turno;
- si no consta nada, se restaura como dibujo local y se avisa;
- sin lista o con coincidencia parcial no se cambia nada;
- nunca se borra ni se modifica el archivo o borrador importado.

`tests/capas-identidad-libro-regression.cjs`: 7/7. No se ha reproducido en real el origen exacto del 1/1 del usuario: sigue siendo HIPÓTESIS.

## 6. Pruebas locales

| Batería | Resultado |
|---|---|
| Base 5ed39c1 antes de cambios | 41/41 Node |
| Rama, todos los `tests/*.cjs` y `*.js` (al final) | **45/45**. Durante el desarrollo, una dependencia de `performance` rompió 5 regresiones del canal; se corrigió en `6cf3c23` |
| `microlab-reloj-regression` | 8/8 (control exp8: FALLA con inicio 15385,7) |
| `microlab-nucleo-regression` | 40/40 |
| `microlab-emisor-regression` | 7/7: adaptador, canal y emisor reales; 8 tramas exactas, sin 15 |
| `capas-identidad-libro-regression` | 7/7 |
| `tests/lab/microlab-simulado.mjs` | 15/15: extensión real y Gartic simulado en loopback |

Pendientes:
- `run-plan` (Core, Lifecycle y Ready): exige el Chrome persistente de `127.0.0.1:9223`, que no estaba abierto; no se arrancó;
- `fixtures` completo: requiere autorización.

## 7. Prueba real (una partida, un intento)

Datos de la sesión:
- guarda `microlab-limpio-20261112T052141-0156ec`: 1 partida, 25 min;
- `real-lab --parar-en 15`, Chrome 157 con perfil temporal, proxy de lista blanca;
- ventana maximizada en DISPLAY2;
- código probado: `4d0fee1`. El commit posterior `e0d9276` solo refresca el texto del reloj en el panel.

**HECHOS OBSERVADOS**

| | Resultado |
|---|---|
| Sala | Privada propia. PLAYERS 1/14 por DOM y captura antes de START |
| Modo | Preset NORMAL personalizado: SLOW, SOLO DRAWING, KEEP DRAWING desactivado |
| Partidas | 1 (`out 5` = 1); READY `15` = 0; no se pulsó Listo |
| Activación | Lienzo activo, Capas inactivo, laboratorio activado desde Core con clics reales |
| Reloj | `speed 1 · ajuste 18 enviado` |
| Inicio y llegada | Evento 11 en 106255,1 ms; llegada a `/draw` 33 ms después |
| Duración del turno | Fin por el evento 24 a **299 997 ms** del evento 11 (estimación: 300 s) |
| Guardas | 10/10 comprobables en ✓; la declaración, marcada en el diálogo |
| Envío | **8/8 escritas en 1009 ms**, ids 131009–131016, en orden |
| Tramas (CDP, independiente de GLT) | 8 × `42[2,7,{t:0,d:1,v:[6,id,[color,1,10],…]}]`, idénticas al plan |
| Después del envío | `sesion` ✗ y `vacio` ✗ (8 operaciones): no hay segundo envío posible |
| Álbum (evento 9) | Las mismas 8 operaciones, con los mismos ids y en el mismo orden; **iguales byte a byte** a las enviadas |
| Ráster nativo del álbum, 1516×848 | **0 px distintos, máximo 0**; 293 px de tinta; recuento por rectángulo 1, 8, 8, 4, 255+1, 1, 15+1, 1 |
| Exportación | `resultado-microlab.json`, pulsando «Exportar resultado» |
| Cierre | STOP, `lab-guard verificar` ok (CDP sin respuesta, proceso terminado, perfil eliminado); 0 procesos `glt-lab-chrome` |

Archivos de evidencia:
- `resumen.json`, `resultado-microlab.json`, `protocolo-album.json` y `comparacion-album.json`;
- `album-canvas-0-1516x848.png`, `sesion.jsonl` y las capturas.

**PASS PROTOCOLO y PASS FIDELIDAD** del patrón de 8 operaciones opacas, por segunda vez y con la implementación nueva.

Defectos de interfaz vistos en real, ninguno del envío:
- La línea del reloj no avanzaba si no cambiaba ninguna guarda; el cálculo sí era fresco. Corregido en `e0d9276` y validado en el humo simulado (15/15), no en real.
- La vista previa se veía a 96 px (1:1). Ahora se amplía a 192 px sin suavizado. Sin validar en real.

## 8. Limitaciones pendientes

- Una sola partida en solitario, con 8 operaciones opacas de alfa 10. No cubre:
  - alfa < 10;
  - lotes reales (decenas o cientos de operaciones);
  - multijugador;
  - presets distintos de NORMAL personalizado.
- Orden evento 11 → `/draw` observado una vez. Velocidades 4, 5, 6 y 7: se bloquean sin probarlas.
- Recarga dentro del turno: bloquea por diseño (`llegadaCarga`). No se ha verificado en real si el servidor envía `elapsedTime` al reconectar.
- Identidad del libro: corrección local 7/7. El origen exacto del 1/1 del usuario no se ha reproducido en real.
- Comprobación de tinta:
  - lee el lienzo de GLT y las capas nativas del tamaño del juego;
  - no cubre lienzos de otro tamaño;
  - exige Capas desactivado.
- La declaración de sala privada y modo Normal es del usuario; GLT no verifica los participantes.
- El contraste del panel no se ha medido con temas personalizados: usa solo tokens `--glt-*`, igual que Capas.
- Pendientes:
  - `run-plan` (requiere el Chrome de `127.0.0.1:9223`);
  - `fixtures` completo (requiere autorización).
- No se han desbloqueado los borradores entre capas. Publicador normal, READY y estable `a88380c` sin cambios. Sin push, merge ni release.
