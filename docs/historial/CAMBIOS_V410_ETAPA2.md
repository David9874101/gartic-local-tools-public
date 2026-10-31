# v4.1.1 — Etapa 2 (GLTDocument)

- Acciones locales agrupadas en historial con cursor de undo/redo.
- Cada cambio de píxeles confirmado por Painter se asocia con la siguiente acción registrada.
- Guardamos región afectada y hashes FNV-1a before/after; no duplicamos el búfer RGBA en exportaciones JSON.
- Validamos secuencias y puntos, y diagnosticamos parches sin pareja.
- Se mantiene `remote.state='untracked'`: NO se afirma que Ctrl+Z o rehacer esté sincronizado remotamente.
- No cambiamos el codificador Tool 1/Tool 8 ni los mecanismos Windows Ink.

**Limitaciones**: el ledger se crea por sesión; los hashes no permiten reconstruir píxeles por sí solos. El historial real del canvas sigue en Painter. La etapa de composición será quien formalice la representación de píxeles y la reconstrucción.
