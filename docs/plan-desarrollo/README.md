# Plan de desarrollo — Blue Resilience OS

Este directorio contiene la documentación del plan de desarrollo del Blue Resilience OS: **entregables por módulo**, **dependencias entre módulos**, **tests asociados** y **criterios de verificación** para dar por completo cada entregable.

No se describe aquí la ejecución del desarrollo; solo la especificación del plan para que equipos y Cursor puedan seguirla.

---

## Documentos

| Documento | Contenido |
|-----------|-----------|
| [01-dependencias-modulos.md](01-dependencias-modulos.md) | Grafo de dependencias entre módulos, orden de fases y criterios de “módulo listo para integrar”. |
| [02-entregables-verificacion.md](02-entregables-verificacion.md) | Por cada módulo (M0–M16): lista de entregables, tests asociados y verificaciones para considerar cada entregable completo. |
| [entregables/](entregables/) | **Documentación extensa por módulo**: un archivo independiente por módulo (M00–M16) con descripción detallada de cada entregable, qué desarrollar, tests y criterios de verificación. |

---

## Resumen de fases

- **Fase 0**: M0 (Principios), M4 (Data Contracts) — fundamentos sin dependencias internas.
- **Fase 1**: M2 (Auth), M1 (API), M3 (Event Ingestion) — capa de entrada.
- **Fase 2**: M5 (Raw Data Lake), M6 (Geospatial Core) — infra y núcleo de datos.
- **Fase 3**: M7 (ETL), M8 (QC), M9 (Impact), M10 (Prioritization), M11 (Scenario) — workers.
- **Fase 4**: M12 (Operations), M13 (Reporting), M14 (ONDA Notary) — operaciones y evidencia.
- **Fase 5**: M15 (Observability), M16 (UI) — observabilidad y frontend.

La documentación detallada de cada módulo (alcance, componentes, consideraciones) está en [../modulos/](../modulos/).
