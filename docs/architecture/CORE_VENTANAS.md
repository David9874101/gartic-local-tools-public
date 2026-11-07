# Core · Gestor de ventanas (`GLTCore.windows`) y regiones protegidas

Rama `exp/glt-hud-core-ventanas` (desde `a879684`). Código: `core-windows.js`, cargado justo después de `core.js` en el manifiesto.
Primer y único usuario por ahora: el panel de capas (`Modulos/Lienzo/capas/capas-lienzo.js`).

## 1. Objetivo

Un solo gestor, en Core, decide dónde va cada ventana flotante de GLT, cómo se apila, cuándo se compacta o minimiza y cómo se limpia.
Los módulos (Lienzo, Capas, Visor y los futuros) solo pintan el contenido. No hay gestores duplicados por módulo.

Reglas:
- **Nunca colocar automáticamente un panel grande encima del lienzo.** Si no hay hueco: compacto; si tampoco, pastilla minimizada.
- **El usuario manda:** una ventana movida a mano se queda donde la puso, también encima del lienzo. Solo se corrige si queda fuera de la vista o encima de un control crítico.
- **Diálogos de la página primero:** con un diálogo abierto fuera de GLT, las ventanas gestionadas ceden (translúcidas y sin eventos).
- **Tema:** solo tokens `--glt-*` publicados por `GLTCore.ui.syncTheme()`, con el tema por defecto como respaldo. Cambiar el tema actualiza las ventanas sin recargar.

## 2. Apilamiento

| Capa | Elemento | z-index | Contexto |
|---|---|---|---|
| Página de Gartic | lienzo, herramientas, diálogos | los suyos | documento |
| Lienzo de GLT | `#glt-native-canvas` (host) | 2147483000 | `position:fixed`; el escenario tiene `overflow:hidden`: el zoom y el desplazamiento quedan recortados al rectángulo del lienzo |
| **Ventanas gestionadas** | `#glt-capa-ventanas` | 2147483500 | `position:fixed; inset:0; isolation:isolate; pointer-events:none`; dentro, cada ventana tiene `pointer-events:auto` y un z local que solo ordena el foco |
| Ventanas heredadas | `#glt-panel`, `#glt-launcher`, `#glt-viewer`, `#glt-reference`, ajustes y consola de Lienzo, avisos | 2147483599–2147483647 | cada una en su propio contexto |

- El orden de foco no compite con la página: los z de las ventanas viven dentro del contexto aislado de la capa, no en el documento.
- El lienzo de GLT no puede tapar el HUD con ningún zoom o desplazamiento: su host está debajo de la capa y además recortado.
- Las ventanas heredadas siguen por encima de la capa hasta que se migren (§6). El gestor las trata como regiones no críticas para no colocar nada encima.

## 3. API

```js
const v = GLTCore.windows.open({
  id: 'capas',                 // [a-z0-9:-], único; abrir otra vez el mismo id devuelve la ventana existente (sin duplicar)
  owner: 'Lienzo · Capas',     // dueño (diagnóstico)
  title: 'Capas',
  ancho: 290, anchoCompacto: 94,
  signal,                      // al abortar se cierra y se limpia todo
  alCompactar: compacto => …   // el módulo repinta su contenido para el modo compacto
});
// v → { id, el, body, acciones, compacto, minimizado, manual, setTitle, focus, minimize, restore, reposition, resetPosition, close }

const off = GLTCore.windows.protect('gartic:controles', {
  owner: 'Lienzo', critical: true, signal,
  rects: () => [...]           // DOMRect actuales; se consultan en cada recolocación
});

GLTCore.windows.relayout();    // recolocar ahora
GLTCore.windows.list();        // diagnóstico: id, dueño, modo, manual, rect, z
GLTCore.windows.regions();     // diagnóstico: regiones (registradas y heredadas)
GLTCore.windows.layer;         // la capa #glt-capa-ventanas (o null)
```

## 4. Colocación

Orden automático: **completo → compacto → pastilla**, siempre fuera de todas las regiones (críticas y no críticas).
- Los candidatos se toman junto a cada región y en los bordes de la vista.
- La pastilla, si no queda ningún hueco libre, va donde menos área tape, sin tocar ningún crítico.

Posición manual (arrastre por la cabecera, más de 3 px):
- se guarda;
- se respeta al cambiar el tamaño de la vista;
- si queda fuera de la vista o sobre un crítico, se desplaza lo mínimo;
- si no cabe, compacta y, como último recurso, pastilla;
- doble clic en la cabecera: vuelve a la colocación automática.

Vigilancia:
- recolocación al cambiar el tamaño (60 ms);
- cada segundo: ventanas fuera de la vista, sobre críticos, automáticas que chocan con algo y automáticas compactas o minimizadas que ya caben en grande;
- para saber si ya cabe un modo mejor, el vigilante usa las medidas guardadas, sin volver a medir. `aplicar` y `medir` solo escriben lo que cambia: una ventana quieta no produce mutaciones (prueba W16).

Medida: `medir(v, modo)` aplica un instante los atributos del modo (el CSS del contenido depende de `data-compacto`) y los restaura. Así no se lee el alto de otro modo.

Persistencia: `chrome.storage.local['glt:core:windows']` = `{id: {x, y, manual, compacto, min}}`. Sin contenido ni datos del usuario.

## 5. Regiones protegidas

| Región | Dueño | Crítica | Rectángulos |
|---|---|---|---|
| `lienzo:superficie` | Lienzo | no | escenario visible del lienzo de GLT |
| `gartic:controles` | Lienzo | **sí** | `.tools`, `.colors`, `.options`, `.content-button`, `.time` de Gartic (fuera de GLT) |
| `heredada:*` | Core | no | ventanas heredadas de GLT visibles |
| `ventana:*` | Core | no | las demás ventanas gestionadas |

- Se registran con `signal`: al desmontar Lienzo o las capas desaparecen y no queda ninguna.
- Pendiente: la barra de grosor y opacidad de GLT y los avisos no tienen región propia; hoy la barra se cubre con `.options`. Especificación en §5.1.

### 5.1 Especificación: grosor, opacidad y avisos de GLT (no implementada)

Hoy la barra de grosor de GLT y la opacidad solo quedan protegidas porque están dentro de `.options`. Los avisos no tienen región. Diseño propuesto:

| Región | Dueño y lugar de registro | Crítica | Rectángulos | Ciclo de vida |
|---|---|---|---|---|
| `lienzo:grosor` | Lienzo, en el `mount` de la función `sizes` (`native-extras.js`) | **sí** | `.glt-size` visible | `api.signal`: desaparece al desactivar Lienzo o la función |
| `lienzo:opacidad` | Lienzo, junto a la anterior | **sí** | el control de opacidad visible: `.bxopacity` nativo o el control propio de GLT si lo sustituye | `api.signal` |
| `core:avisos` | Core, en `notice()` al crear `#glt-notices` | no; **sí** mientras tenga un aviso con acción (`.glt-notice-action`) | `#glt-notices` | se quita al vaciarse la caja |

Reglas para todas las regiones:
1. `rects()` solo lee (`getBoundingClientRect`); no mide con mutaciones ni sondea. Si el elemento no está visible, devuelve `[]`.
2. Los rectángulos siguen solos los cambios del usuario: por ejemplo, la columna de herramientas movida con el agarre de `native-extras` (su `transform` ya está en el rectángulo).
3. **Opción nueva `transitoria: true`**, para los avisos: la región se evita al colocar una ventana automática, pero el vigilante no la usa para desplazar una ventana ya colocada. Así un aviso que aparece y desaparece no hace saltar el panel.
   - Si el aviso tiene acción, es crítico: una ventana encima se aparta, sea automática o manual.
4. Los identificadores van con el prefijo del dueño y se registran siempre con `signal`.

Pruebas que deberán acompañar la implementación:
- `hud-ventanas` R2 con las tres regiones en las cinco resoluciones;
- W16 con un aviso que aparece y desaparece: ninguna ventana manual se mueve y la automática como máximo una vez;
- un aviso con acción bajo un panel colocado a mano: el panel se aparta y el botón recibe el clic.

## 6. Migración futura (no realizada: etapa D)

| Ventana | Hoy | Migración propuesta | Riesgos |
|---|---|---|---|
| Ajustes de Lienzo (`#glt-canvas-settings-panel` y su engranaje) | posición propia junto al lienzo, z 2147483600/601 | `open({id:'lienzo:ajustes'})`; el engranaje queda dentro del host del lienzo, sin ventana | atajos de teclado que abren y cierran el panel: deben seguir pasando por `canvas-shortcuts.js` |
| Consola de Lienzo (`#glt-log-console`) | z 2147483608, arrastre propio | `open({id:'lienzo:consola', ancho:420})`, minimizada por defecto | volumen de mensajes: el contenido debe seguir virtualizado |
| Visor (`#glt-viewer`) | z 2147483602, tamaño libre | `open` con `ancho` variable (necesita redimensionado en el gestor: aún no existe) | imágenes grandes: el gestor solo mueve el marco, no el contenido |
| Referencias (`#glt-reference`) | z 2147483599 | `open({id:'ref'})`; **no** se modifica REF para arreglar el Lienzo: la migración se hará en su propia rama | REF tiene su propio ciclo de vida |
| Panel de Core y lanzador | z 2147483600/601 | se quedan fuera del gestor: son el punto de entrada y deben estar siempre accesibles | ninguno |
| Avisos (`#glt-notices`) | z 2147483640 | fuera del gestor (no son ventanas); se registrarán como región no crítica | — |

Funciones que el gestor necesitará para esa migración y que hoy no tiene:
- redimensionar con el borde;
- ventanas modales propias de GLT (por encima de la capa);
- anclar a una región (p. ej. siempre a la derecha de las herramientas).
