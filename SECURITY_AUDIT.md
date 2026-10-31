# GLT — Auditoría de seguridad (2026-10-31)

**Alcance:**
- versión estable `a88380c` (solo lectura, sin modificar);
- rama de colores `32bc456`;
- prototipo del actualizador `feature/glt-updater`, corregido en `a6898ad`;
- copias de seguridad `feature/glt-backup` (`9a83d0b`);
- laboratorio `research-tools`.

**Método:** análisis estático (sumideros, mensajería, permisos, almacenamiento, peticiones), revisión manual, fuzzing de los importadores y pruebas dinámicas en entornos locales. No se ha atacado ningún servicio real ni ningún perfil de usuario, y no se ha publicado nada. Referencias: modelo de seguridad de Chrome MV3 (mundos aislados, CSP por defecto sin `unsafe-eval`, mensajería) y OWASP (validación de entrada, deserialización, *path traversal*, cadena de suministro).

> Que no haya detecciones antivirus no significa que no haya vulnerabilidades. Este informe distingue **confirmadas** (con evidencia reproducible), **por análisis** (deducidas del código y del comportamiento documentado de Chrome, sin explotarlas contra el sitio real), **sospechas** y **falsos positivos**.

## 1. Inventario de permisos y conexiones (`a88380c`)
| Elemento | Uso observado | Valoración |
|---|---|---|
| `storage` | Preferencias de todos los módulos y credenciales del visor | Necesario. Ver S5. |
| `tabs` | `tabs.query` por URL (Pinterest y Pixiv), `get`, `update`, `create`, `sendMessage` | **Probablemente innecesario** (S6). |
| `declarativeNetRequestWithHostAccess` | Regla de `Referer` para las imágenes de Pixiv (`pixiv-rules.json`) | Necesario y acotado. |
| `identity` | OAuth de DeviantArt (`launchWebAuthFlow`, PKCE S256 y comprobación de `state`) | Necesario. |
| `host_permissions` | pinterest.com, i.pinimg.com, pixiv.net, i.pximg.net, xiaohongshu.com, rednote.com, \*.xhscdn.com, pixabay.com, deviantart.com, `http://localhost:8765` y `:8766` | Coherente con los proveedores del visor y el OAuth local. |
| Ausentes | `externally_connectable`, `web_accessible_resources`, CSP propia (se usa la de MV3) y `scripting` | Positivo: ninguna web puede enviar mensajes a la extensión ni cargar sus recursos. |

**Conexiones salientes:** solo las inicia el usuario, hacia los proveedores del visor y el servicio OAuth local. **No hay telemetría, analítica ni JavaScript remoto.** Las imágenes de los proveedores se cargan como `<img>`, así que el CDN correspondiente ve la IP del usuario, como en cualquier navegación normal.

**Servicios locales (`oauth-local`):** escuchan solo en `127.0.0.1`. Comprueban `Host` y `Origin` (protección frente a DNS rebinding y CSRF), validan `state` con `compare_digest`, guardan los tokens solo en RAM y no registran códigos.

**Persistencia:**
- `chrome.storage.local`: unas 20 claves `glt*` y `glt:module:*`, incluidas credenciales (`gltRefPixabayKey`, `gltRefDeviantAuth`, `gltRefDeviantToken`).
- `chrome.storage.session`: estado temporal de las búsquedas de Pinterest.
- **IndexedDB `glt_ref_library`**: biblioteca local de imágenes del visor (S3).
- Ningún uso de `localStorage` ni de cookies.

## 2. Modelo de amenazas
| Actor | Capacidad | Activos en riesgo |
|---|---|---|
| Script en garticphone.com (el juego, un anuncio o una XSS del sitio) | Ejecuta JS en el mundo principal, comparte el DOM con los content scripts y accede al almacenamiento del origen | Estado de GLT, biblioteca de imágenes, integridad del dibujo |
| Proveedor externo malicioso o comprometido | Respuestas manipuladas (URLs, títulos, tamaños) | Interfaz del visor, recursos |
| Archivo malicioso (paleta, copia de seguridad, release) | Contenido arbitrario | Ajustes, memoria y CPU, instalación |
| Origen de actualizaciones manipulado | Paquetes, metadatos o versiones antiguas | Código instalado |
| Proceso local sin privilegios especiales | Conexión a puertos locales (CDP, OAuth) y escritura en carpetas del usuario | Navegador del laboratorio, configuración del actualizador |
| Web cualquiera | Peticiones a `localhost` desde el navegador | Servicios OAuth locales, CDP |

## 3. Hallazgos
| ID | Gravedad | Estado | Componente | Resumen |
|---|---|---|---|---|
| S1 | **Media** | **Confirmada y corregida** (prototipo) | Actualizador · `rollback` | Salto de directorio: `to: "..\\..\\x"` instalaba una carpeta ajena |
| S2 | Media-baja | **Confirmada y corregida** (prototipo) | Actualizador · `prepare` | Se podía instalar una versión firmada **más antigua** (downgrade) |
| S3 | **Media** (privacidad) | Por análisis | Visor · IndexedDB | La biblioteca de imágenes vive en el origen de garticphone.com |
| S4 | Baja-media | Por análisis | Mensajería · eventos `glt:*` | Canales DOM sin autenticar entre la página y los mundos de GLT |
| S5 | Baja | Por análisis | Credenciales | Tokens y clave de API en `storage.local`, legibles desde los content scripts |
| S6 | Baja | Sospecha | Manifiesto | Permiso `tabs` probablemente prescindible |
| S7 | Baja | Confirmada | Paquete | Se distribuyen 3 archivos JS que no se cargan (`canvas-native-bridge.js`, `canvas-tools.js`, `canvas-viewport.js`) |
| S8 | Informativa | Por análisis | Temas | `savedPalettes[nombre]` con el nombre `__proto__` altera el prototipo de ese objeto (entrada local del usuario) |
| S9 | Baja | Confirmada | Colores · `.gpl` | Con 4 MB construye unas 400.000 entradas antes de recortar a 4096 (258 ms) |
| L1 | **Alta (laboratorio)** | **Confirmada y corregida** | research-tools | 94 Chrome de laboratorio huérfanos con CDP en `127.0.0.1` y 763 procesos |
| L2 | Informativa | Confirmada | Laboratorio | Chrome 9223 con CDP en `127.0.0.1`, sin `--remote-allow-origins` |

### S1. Salto de directorio en `rollback` (actualizador, prototipo)
- **Evidencia:** `tools/glt-updater/test-attacks.mjs` contra `a8bfcba` → `VULNERABLE … instalado: EVIL 6.6.6`.
- **Impacto:** quien pueda ordenar al host un `rollback` (la propia extensión, o un contexto de extensión comprometido que use `background.js`) instalaría como GLT cualquier carpeta con un `manifest.json`.
- **Corrección (`a6898ad`):** solo se aceptan copias listadas por el propio host. **Mitigación demostrada:** `bloqueado · copia de seguridad desconocida: ..\..\evil`.

### S2. Downgrade (actualizador, prototipo)
- **Evidencia:** el mismo script → `VULNERABLE … instalada 4.6.24` estando instalada la 4.6.25.
- **Impacto:** reinstalar una versión firmada con un fallo conocido.
- **Corrección:** `prepare` rechaza versiones iguales o anteriores; volver atrás solo es posible con «Revertir» desde copias locales. **Demostrado:** `bloqueado · la release 4.6.24 no es posterior…`.

### S3. Biblioteca de imágenes en el origen de la página
- **Evidencia (código):** `content.js:30` abre `indexedDB.open('glt_ref_library')` desde un content script. Según el modelo de Chrome, las API web de almacenamiento de un content script usan el **origen de la página** (`https://garticphone.com`), no el de la extensión.
- **Impacto:** cualquier script de garticphone.com puede leer las imágenes que el usuario cargó en su biblioteca local y añadir o borrar entradas. Nombres y URLs se muestran con `textContent` y `img.src`, así que no se ha visto ejecución de código; el problema es de privacidad e integridad.
- **No se ha explotado** contra el sitio real, por las reglas del encargo.
- **Corrección recomendada:** guardar la biblioteca en el origen de la extensión (IndexedDB en un documento `offscreen` o en una página de la extensión, accedida con `chrome.runtime` y mensajes) y migrar los datos actuales.

### S4. Canales de eventos DOM sin autenticar
- **Evidencia (código):** escuchas de eventos del DOM que un script de la página también puede emitir:
  - `window` · `glt:module-visibility` en `native-canvas.js:279`, `native-extras.js:149`, `proxy.js:49`, `test-canvas.js:162` y `canvas-shortcuts.js:58`;
  - `document` · `glt:protocol-status` y `glt:protocol-result` en `protocol-adapter.js:3/5`;
  - `glt:protocol-dispatch` y `glt:protocol-history` en `proxy.js:6/7`;
  - `glt:protocol-command` y `glt:protocol-query` en `ws-protocol-main.js:390/391`, que corre en el mundo principal.
- **Impacto:** un script de la página puede desactivar Lienzo, falsear el estado del protocolo que ve GLT o pedir operaciones al script del mundo principal. **No da más poder del que la página ya tiene sobre su propio socket**, pero permite sabotear o confundir a GLT.
- **Corrección recomendada:**
  - canal privado entre mundos (`MessageChannel` con un *nonce* por sesión entregado una sola vez al arrancar), descartando eventos sin él;
  - `glt:module-visibility` transmitido por `chrome.storage.onChanged` o mensajería de la extensión, no por eventos de `window`.
- **Pendiente:** confirmarlo dinámicamente en un entorno de extensión aislado propio, no en Gartic real.

### S5. Credenciales accesibles desde los content scripts
- **Contexto:** `chrome.storage.local` es legible por los content scripts, que se ejecutan en un proceso compartido con la página.
- **Riesgo:** un fallo del renderizador o una vulnerabilidad del content script expondría la clave de Pixabay y los tokens de DeviantArt.
- **Recomendación:** guardar las credenciales solo en el *service worker* (por ejemplo, `storage.session`, accesible por defecto solo desde contextos de confianza, con un refresco persistente cifrado o la reautorización) y hacer siempre las llamadas a las API desde `background.js`.
- Las **copias de seguridad nunca las exportan**: está comprobado en las pruebas.

### S6. Permiso `tabs`
- `tabs.query` por URL y la lectura de `tab.url` funcionan también con `host_permissions` sobre esos dominios. Retirar `tabs` reduciría el aviso de permisos (lectura del historial de navegación).
- **Validar antes** los flujos de Pinterest, Pixiv y RedNote sin ese permiso.

### S7. Archivos no cargados dentro del paquete
- Los tres archivos no aparecen en el manifiesto ni los referencia ningún código. `canvas-native-bridge.js` describe un enganche a los *chunks* de webpack del juego.
- Aunque no se ejecutan, aumentan la superficie y la confusión. **Recomendación:** que el paquete se construya desde la lista del manifiesto (el publicador del actualizador ya comprueba los archivos referenciados) o retirarlos de la rama de distribución.

### S8 y S9
- **S8:** usar `Object.create(null)` o validar los nombres (no admitir `__proto__`, `constructor` ni `prototype`).
- **S9:** cortar la lectura al alcanzar `MAX_COLORS`. El tiempo máximo observado es aceptable (258 ms con 4 MB).

### L1. Chrome de laboratorio huérfanos con CDP
- **Evidencia:** 94 instancias `glt-lab-chrome-*` vivas desde el 28 y 29 de octubre, cada una con CDP en un puerto aleatorio de `127.0.0.1`, y 763 procesos de Chrome en total.
- **Impacto:** cualquier proceso local podía controlarlas, además del consumo de memoria. Las web no podían, porque ninguna usaba `--remote-allow-origins`. **No afecta a los usuarios de GLT.**
- **Corrección:** se cerraron solo esas instancias (quedan 11 procesos y el Chrome 9223 intacto). Ahora `lib/chrome.mjs` cierra las instancias al salir (`exit`, `SIGINT`, `SIGTERM`) y, al arrancar, retira las huérfanas de más de 30 minutos.

### L2. Chrome 9223
Necesario para las pruebas; escucha solo en `127.0.0.1` y sin orígenes web permitidos. **Recomendación:** cerrarlo al terminar cada sesión de pruebas.

## 4. Falsos positivos y riesgos descartados (con evidencia)
- **`innerHTML` (3 usos):** cadenas estáticas propias (iconos SVG y plantillas fijas). No hay datos externos.
- **`access_token` y `refresh_token`:** son nombres de variables. No hay secretos en el código ni en el historial de Git (barrido completo de los 35 commits).
- **Nombres de temas, conjuntos, colores y resultados del visor:** se muestran con `textContent` o atributos. La prueba con `<img onerror>` y `<script>` en nombres y notas da 0 elementos creados y 0 ejecuciones.
- **URLs remotas:** solo como `img.src`. Los enlaces de Pixiv se construyen sobre `https://www.pixiv.net/` con identificadores; las pestañas se abren con URLs construidas por el código.
- **Mensajes de `chrome.runtime`:** solo llegan desde contextos de la extensión (no hay `externally_connectable`), y cada receptor de `background.js` comprueba la URL o pestaña del remitente y el tipo de mensaje.
- **Actualizador, enlace simbólico y bomba ZIP:** ya estaban bloqueados antes de la corrección (por `tar` por defecto y por la lista de archivos, y en cualquier caso exigen la clave de firma). Ahora además se rechazan explícitamente y con límites de tamaño.
- **OAuth local:** el CSRF y el DNS rebinding hacia `localhost` están mitigados con la validación de `Host`, `Origin` y `state`.

## 5. Pruebas que demuestran la mitigación (todas locales)
| Prueba | Resultado |
|---|---|
| `glt-backup-wt/tests/backup-tests.cjs` (respaldo, lógica) | **21/21**: sin credenciales, integridad SHA-256, archivos no JSON o de otro formato, esquema futuro, más de 2 MB, 10.000 niveles, 100.000 nodos, textos enormes, `__proto__`/`constructor`/`prototype` con `Object.prototype` intacto, valores hostiles rechazados uno a uno, otra versión o ID, aplicación por categorías, preferencias ajenas y desconocidas intactas, fallo de escritura con reversión completa, punto de restauración |
| `research-tools/test-core-backup.mjs` (respaldo, navegador) | **18/18**: exportación sin credenciales, 6 archivos inválidos rechazados sin cambios, vista previa con filas rechazadas, aplicación, restauración, 5 temas de Core (incluido uno personalizado), 0 peticiones externas |
| `research-tools/test-security-importers.mjs` (importadores de color) | **23/23**: 15.000 archivos aleatorios y 15.000 mutaciones (`.cls` real, `.aco`, `.ase`, `.gpl`, `.json`, `.hex`) sin resultados inválidos ni bloqueos (máximo 0,6 ms); casos extremos (recuentos de 2³²−1, 4 MB, 100.000 niveles, nombres de 1 MB) con errores controlados; `Object.prototype` intacto |
| `glt-updater-wt/tools/glt-updater/test-attacks.mjs` | Antes de la corrección: 2 vulnerables (S1, S2). Después: **5/5 bloqueados** (salto de directorio, downgrade, enlace simbólico, bomba ZIP, mensaje de 64 MB) |
| `glt-updater-wt/tools/glt-updater/test-updater.mjs` y `research-tools/test-core-updates.mjs` | **23/23** y **19/19** tras el endurecimiento: firma, integridad, rutas, versiones, bloqueos en partida, reversión y notas como texto |
| Regresión de la rama de copias de seguridad | Fixtures 48/48, planes 64/64, Node 14/14 |

## 6. Riesgos residuales y cobertura pendiente
- **S3, S4, S5 y S6 no están corregidas en la estable `a88380c`**, por indicación expresa. Se proponen ramas separadas con sus pruebas.
- **S4** está deducida del código: falta confirmarla en un entorno de extensión aislado propio. El arnés del laboratorio no reproduce los mundos aislados.
- **Actualizador:** la confianza descansa en la clave pública fijada (`allowed_signers`) y en la configuración del host, que el usuario puede modificar. Un proceso local con permiso de escritura en esa carpeta podría sustituir la clave. Recomendaciones: clave fijada también en el código del host, permisos NTFS restringidos y clave privada de firma fuera del equipo de uso diario.
- **Dependencia `py3-pinterest==2.0.0`** (biblioteca no oficial, servicio opcional): no se ha auditado contra bases de vulnerabilidades, porque no hay `pip-audit` instalado ni consulta en línea. Recomendaciones: `pip-audit` y `--require-hashes`.
- **No auditados en esta fase:** el flujo OAuth real de DeviantArt, los flujos con Selenium de `py3_server.py`, el propio MCP de REA y el comportamiento con proveedores reales manipulados (solo hay análisis del código de presentación).
- **Copias de seguridad:** la integridad SHA-256 detecta daños o ediciones, **pero no es una firma**: quien edite el archivo puede recalcularla. La protección real es la validación estricta por clave y la vista previa.
- La biblioteca de imágenes (IndexedDB) y los datos de dibujo quedan fuera del respaldo a propósito.

## 7. Correcciones recomendadas (orden propuesto, en ramas separadas y sin tocar la estable)
1. **S3**: mover la biblioteca al origen de la extensión y migrarla.
2. **S4**: canal privado entre mundos con *nonce*; visibilidad de módulos por almacenamiento o mensajería de la extensión.
3. **S5**: credenciales solo en el *service worker*.
4. **S6**: retirar `tabs` tras validar los flujos.
5. **S7**: paquete construido desde el manifiesto.
6. **S8 y S9**.
7. Actualizador: clave fijada en el código y permisos de carpeta, antes de cualquier registro real.
