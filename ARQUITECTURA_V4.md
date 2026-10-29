# Gartic Local Tools 4.0.0 — Núcleo modular (etapa 1)

Base: v3.9.7. Se conservaron los componentes y su comportamiento existente.

## Nuevo contrato de módulos
- `core.js` carga primero y publica `window.GLTCore`.
- `GLTCore.registerModule(nombre, {defaults,start,stop})` registra un módulo único.
- `module.load()` / `module.update(patch)` persisten las preferencias en `chrome.storage.local`, bajo `glt:module:<nombre>:config`.
- `GLTCore.log(nivel, modulo, mensaje)` y `module.log(mensaje)` canalizan logs; se pueden consultar con `GLTCore.console.events()`.
- `GLTCore.ui.createWindow({id,title,...})` crea ventanas con estructura de cabecera compartida.
- Configuraciones predeterminadas documentadas bajo `Core/Configuraciones/<Módulo>/config.json`. Chrome no permite editar directamente estos JSON empaquetados: la configuración efectiva se guarda separada en storage.

## Alcance de migración
- Visor de referencias: registrado en Core y enlazado al servicio de logs; su interfaz y ajustes existentes continúan intactos.
- Lienzo: registrado en Core; ventana de ajustes mediante servicio central, con atajos/activación migrando a configuración aislada mientras se conserva lectura de las claves antiguas para compatibilidad.
- Consola nueva: API de eventos + acceso desde DevTools (`GLTCore.console.events()`). La consola visual anterior se conserva para no romper la interfaz.

## Pendiente en siguientes iteraciones
- Extraer la implementación completa del visor desde `content.js` a `modules/visor/` (hoy sigue siendo monolítica).
- Migrar todos los estilos a tokens visuales centrales; aún hay CSS heredado.
- Corregir la ejecución de atajos que dependen de selectores del DOM de Gartic; este cambio NO lo resuelve.

## Validación
Sintaxis estática JS y contenido ZIP. No se ha podido verificar en una partida real.
