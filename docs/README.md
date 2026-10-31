# Documentación de Gartic Local Tools

Índice por categorías. Los documentos históricos se conservan sin cambios de contenido (solo se actualizaron rutas de enlaces).

## Arquitectura (`architecture/`)

Diseño de Core, del Lienzo y de sus componentes.

| Documento | Tema |
|---|---|
| [AISLAMIENTO_MODULAR_V4614.md](architecture/AISLAMIENTO_MODULAR_V4614.md) | GLT v4.6.14 — aislamiento del lienzo original |
| [ARQUITECTURA_V4.md](architecture/ARQUITECTURA_V4.md) | Gartic Local Tools 4.0.0 — Núcleo modular (etapa 1) |
| [ETAPA3_COMPOSITOR.md](architecture/ETAPA3_COMPOSITOR.md) | Etapa 3 — GLTCompositor v4.1.2 |
| [ETAPA4_CODIFICADOR.md](architecture/ETAPA4_CODIFICADOR.md) | Etapa 4 — GLTEncoder, v4.2.0 |
| [ETAPA6_DEGRADADOS.md](architecture/ETAPA6_DEGRADADOS.md) | Etapa 6 — Gradientes y complejidad (primera entrega) |
| [PLAN_ETAPAS_V41.md](architecture/PLAN_ETAPAS_V41.md) | GLT v4.1 — Etapas 1 y 2 (cimientos) |
| [REINICIO_LIENZO_DESDE_CERO.md](architecture/REINICIO_LIENZO_DESDE_CERO.md) | Reinicio limpio del lienzo |
| [SELECTOR_COLORES.md](architecture/SELECTOR_COLORES.md) | Selector y administrador de colores (módulo Lienzo) |

## Auditorías (`audits/`)

Auditoría de seguridad y diagnósticos de protocolo e historial.

| Documento | Tema |
|---|---|
| [AUDITORIA_24_SNAPSHOT.md](audits/AUDITORIA_24_SNAPSHOT.md) | GLT 4.6.4 — Envío del estado visible |
| [AUDITORIA_29_FIX_4610.md](audits/AUDITORIA_29_FIX_4610.md) | GLT 4.6.10 - corrección dirigida del historial nativo |
| [AUDITORIA_32.md](audits/AUDITORIA_32.md) | Auditoría diagnóstico #32 — GLT 4.6.12 |
| [AUDITORIA_DIAGNOSTICO_23_V463.md](audits/AUDITORIA_DIAGNOSTICO_23_V463.md) | GLT v4.6.3 — Diagnóstico 23 y corrección conservadora |
| [AUDITORIA_Y_CORRECCIONES_v462.md](audits/AUDITORIA_Y_CORRECCIONES_v462.md) | GLT v4.6.2 — diagnóstico #22 y trazos (10) |
| [SECURITY_AUDIT.md](audits/SECURITY_AUDIT.md) | GLT — Auditoría de seguridad (2026-10-31) |

## Investigación y pruebas (`research/`)

Pruebas de integraciones (Pixiv, Pinterest, DeviantArt) y experimentos.

| Documento | Tema |
|---|---|
| [EXPERIMENTO_HIBRIDO_V466.md](research/EXPERIMENTO_HIBRIDO_V466.md) | GLT v4.6.6 — Primera ruta híbrida vectorial (experimental) |
| [PRUEBA_DEVIANTART_V4622.md](research/PRUEBA_DEVIANTART_V4622.md) | DeviantArt v4.6.22: prueba de endpoints comunitarios |
| [PRUEBA_GPMod_UNDO_REDO_V469.md](research/PRUEBA_GPMod_UNDO_REDO_V469.md) | Gartic Local Tools 4.6.9 — Prueba experimental de historial nativo |
| [PRUEBA_PIXIV.md](research/PRUEBA_PIXIV.md) | v1.8 — Pixiv |
| [PRUEBA_PIXIV_V19.md](research/PRUEBA_PIXIV_V19.md) | v1.9 Pixiv — corrección de imágenes invisibles |
| [PRUEBA_V16.md](research/PRUEBA_V16.md) | Prueba de Pinterest con sesión iniciada — v1.6 |
| [PRUEBA_V17.md](research/PRUEBA_V17.md) | v1.7 — diagnóstico visible |
| [REF_DEVIANTART_TOPIC_V4623.md](research/REF_DEVIANTART_TOPIC_V4623.md) | GLT v4.6.23 — DeviantArt Topic experimental |
| [REF_OAUTH_DIAGNOSTICO_V4620.md](research/REF_OAUTH_DIAGNOSTICO_V4620.md) | GLT v4.6.20 — OAuth DeviantArt diagnóstico |

## Historial de cambios (`changelog/`)

Notas de cada versión anterior a 4.7.0, en orden. El registro vigente está en [CHANGELOG.md](../CHANGELOG.md).

82 documentos; índice detallado en [changelog/README.md](changelog/README.md).

## Líneas base (`baselines/`)

Huellas de integridad históricas. La que usan las pruebas está en [tests/baselines/](../tests/baselines/).

| Documento | Tema |
|---|---|
| [BASELINE_SHA256_V4051.json](baselines/BASELINE_SHA256_V4051.json) | Huellas SHA-256 |

## Otros documentos

Junto a su código: [Modulos/REF/Buscadores/AI_FILTER_NOTES.md](../Modulos/REF/Buscadores/AI_FILTER_NOTES.md) y [oauth-local/INSTRUCCIONES.md](../oauth-local/INSTRUCCIONES.md).
