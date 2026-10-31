# Selector y administrador de colores (módulo Lienzo)

Rama `feature/glt-color-manager`, creada desde `a88380c` en un worktree aislado (`C:\GarticPhoneMod\glt-color-wt`). La rama estable no se ha tocado.

## Auditoría previa
- **Selector anterior** (`native-extras.js`, función `colors`): rueda de tono y saturación, con el valor en un control deslizante. Dibujaba el canvas píxel a píxel con un bucle (W·2)² en cada cambio. Incluía historial de 6 colores recientes en `gltNativeExtras.recent` y ajustes `wheelH`, `wheelS` y `wheelV`.
- **Elegir un color** (`chooseColor`): si existe la muestra nativa, se pulsa; si no, se usa `api.setColor` y se marca `data-glt-custom-color`. El protocolo usa el color del motor (cfg del d:1).
- **Atajos**: un único despachador en `canvas-shortcuts.js`, con las tablas `defaults` y `names` y la ejecución mediante `GLTNativeCanvas.execute(action)`.
- **Aislamiento**: cada función se registra con `registerFeature`, se monta con la sesión nativa y se libera con `api.signal`. El evento `glt:module-visibility` desactiva Lienzo.

## Arquitectura
| Archivo | Cambio |
|---|---|
| `Modulos/Lienzo/color-formats.js` (nuevo) | Funciones puras: HSV, RGB, HEX, CMYK y Lab; lectura de `.cls`, `.aco`, `.ase`, `.gpl`, `.json` y listas HEX; exportación a JSON, GPL y HEX; detección por contenido. También se carga en Node para las pruebas. |
| `Modulos/Lienzo/color-manager.js` (nuevo) | `GLTColorUI.createWheel`: anillo de tono y cuadrado S/V, con degradados del canvas (sin bucles por píxel) y como mucho un redibujado por fotograma. Panel de conjuntos y selector flotante. Se registra como función `colorManager` y como acción `colorPopup`. Guarda en `chrome.storage.local['gltColorSets']`. |
| `native-extras.js` | La rueda nueva sustituye a la anterior en el mismo sitio, con las mismas clases (`.glt-wheel`, `.glt-wheel-canvas`, `.glt-wheel-label`, `.glt-wheel-chip`). Conserva `wheelH`, `wheelS` y `wheelV`. Botón ▦ para los conjuntos y `GLTNativeExtras.choose`. **Corrección**: elegir un color igual a la muestra nativa ya seleccionada, con un color personalizado activo, no cambiaba el motor. |
| `native-canvas.js` | `registerAction(name, fn)`. `execute()` consulta las acciones registradas, solo con la sesión activa. |
| `canvas-shortcuts.js` | Acción `colorPopup` («Selector de color flotante»), por defecto `V` (Gartic no la usa) y configurable en el panel de atajos existente. TourBox envía teclas, así que basta con asignarle esa tecla. |
| `manifest.json` | `color-formats.js` y `color-manager.js` se cargan antes de `native-extras.js`. |

- **Conjuntos**:
  - Gartic: se lee de la paleta nativa, sin duplicarla ni guardarla.
  - ★ Favoritas.
  - Predeterminados de solo lectura: Básica, Escala de grises, Tonos de piel, Pastel y PICO-8.
  - Personalizados: crear, renombrar, duplicar, subir y bajar, eliminar (con doble confirmación), «+ color actual», quitar con clic derecho, importar con botón o arrastrando al panel, y exportar a JSON, GPL, HEX o todos en JSON.
- **Selector flotante**: se abre centrado en la última posición del puntero (ratón o lápiz; con una tecla de TourBox usa la última posición conocida) y siempre dentro de la ventana. Esc o pulsar fuera lo cierran. Una pulsación fuera sobre el lienzo **no dibuja**.
- **Migración**: la primera vez, los recientes pasan a «Mis colores» sin borrarse de `gltNativeExtras`. Los ajustes de la rueda anterior se respetan.
- **Privacidad**: sin red, cuentas ni telemetría. La prueba registra 0 peticiones externas.

## Estado de los formatos
| Formato | Estado | Evidencia |
|---|---|---|
| `.cls` (Clip Studio Paint) | **Compatible, validado con archivos reales** | Los 36 `.cls` instalados con CLIP STUDIO PAINT 1.5 se leen completos y con cierre exacto de bytes. El archivo del usuario «Conjunto de color adicional.cls» da 371 colores y es idéntico al `spanish/002.cls`. Los nombres en UTF-16 coinciden (por ejemplo, «Negro» y «Blanco»). |
| `.gpl` (GIMP) | Validado solo con fixtures según la especificación | No hay archivos reales en el equipo. |
| `.aco` (Photoshop v1/v2) | Validado solo con fixtures según la especificación | RGB, HSB, CMYK (aproximado) y Lab. La escala de grises se omite con aviso. Sin archivo real. |
| `.ase` (Adobe Swatch Exchange) | Validado solo con fixtures según la especificación | Grupos, RGB, CMYK (aproximado), Gray y LAB. Sin archivo real. |
| `.json` | Formato propio (ida y vuelta) y listas simples | Fixtures. |
| Lista HEX / `.hex` (Lospec) | Fixtures | |

La interfaz indica «validado con fixtures, sin archivo real» al importar esos formatos. **Hace falta un archivo real de cada uno antes de declararlos compatibles.**

## Pruebas
- `tests/color-formats-tests.cjs`: **22/22**. Conversiones (vértices HSV e ida y vuelta exacta en 140 608 colores), cada formato, errores (truncado, firma, tamaño) y los `.cls` reales.
- `tests/color-manager-migration.cjs`: **6/6**. Migración única sin pérdida, saneado, persistencia y solo lectura.
- `research-tools/test-color-manager.mjs` (laboratorio, entrada de confianza por CDP): **20/20**.
  - Anillo y cuadrado con ratón; el trazo transmite el color elegido; lápiz en el cuadrado.
  - `V` abre el selector junto al puntero con el zoom al 205 %; elegir una muestra; lápiz en la rueda flotante.
  - Pulsar fuera cierra sin dibujar; Esc cierra; trazo con zoom con el color correcto; invariantes del protocolo correctos.
  - Operaciones de conjuntos, persistencia y arrastre del `.cls` real, de un `.gpl` y de un archivo no válido.
  - Exportación a GPL, JSON y HEX.
  - Coste: crear la rueda 0,33 ms; 0,17 ms por evento de arrastre; montarla en el panel 2,4 ms.
  - Desactivar Lienzo deja 0 listeners, sin paneles, estilos ni acción; `V` no hace nada.
  - 0 peticiones externas y 0 excepciones.
- Regresión: fixtures del laboratorio **48/48**; planes `glt-core`, `glt-lifecycle` y `glt-ready` con **64/64 comprobaciones y 0 anomalías**; regresiones `.cjs` de GLT **11/11**.

## Pendiente (requiere al usuario o Gartic real)
- Probar en una sala privada real: aspecto en el panel de 106 px, la tecla `V` (que Gartic no la capture) y el lápiz con Windows Ink.
- TourBox real: asignarle `V` (o la tecla elegida) y comprobarlo.
- Archivos reales `.aco`, `.ase` y `.gpl` para validar esos formatos.

## Correcciones (segundo commit)
- Administrador: cabecera, barras y pie fijos; una sola cuadrícula desplazable y virtualizada (probada con 10, 100, 371 y 1200 colores a 900 y 560 px de alto); altura limitada por la ventana.
- Cuentagotas: color en mayúsculas y marcado como personalizado; pulsar la muestra nativa ya seleccionada vuelve a aplicarla. Muestrea la superficie de GLT, que es la composición visible, pero no la capa de referencia ni la de boceto.
- Contorno del pincel y del borrador: diámetro = grosor real × escala de la vista; preferencia en los ajustes; sin presión (GLT no la usa para el grosor).
- Temas: toda la interfaz de colores usa los tokens `--glt-*` de Core; las muestras de color no cambian.
- Reporte con capturas: `research-tools/results/color-fixes/REPORTE.md` (56/56).
