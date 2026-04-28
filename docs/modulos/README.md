# Blue Resilience OS — Documentación por módulo

## Descripción del sistema

**Blue Resilience OS** es una plataforma de gobierno **data-to-decision** para contaminación plástica y resiliencia azul. Se basa en:

- **Eventos**: toda entrada al sistema se modela como evento con tipo, payload y trazabilidad.
- **Grid H3**: todos los cálculos se proyectan en celdas hexagonales (H3) con ventanas temporales (diario, semanal, mensual).
- **Capas de datos**: raw inmutable (S3), operational geo/temporal (PostGIS), evidence/exports (S3 + hashes) para auditoría.
- **Pipelines event-driven**: API y gateways publican a colas (SQS); workers (Lambdas) consumen, procesan y escriben en BD/S3 o en nuevas colas.

La documentación específica de cada módulo está en los enlaces siguientes. Se recomienda leer primero **M0** (principios) y **M4** (contratos de datos).

---

## Índice de módulos

| ID | Módulo | Descripción breve |
|----|--------|-------------------|
| [M0](M00-principios-sistema.md) | Principios del sistema | Reglas base: eventos, grid H3, separación de capas, pipelines event-driven |
| [M1](M01-api-service.md) | API Service | Servicio REST: mapa, rankings, ops, reporting; JWT/ABAC; read-heavy |
| [M2](M02-auth-service.md) | Auth Service | Usuarios, tenants, roles, JWT RS256, JWKS, refresh, MFA, auditoría |
| [M3](M03-event-ingestion-gateway.md) | Event Ingestion Gateway | Entrada de eventos; validación y envelope estándar; publicación a SQS |
| [M4](M04-data-contracts-schemas.md) | Data Contracts & Schemas | JSON Schema por evento, versionado, validación, typings TS/Python |
| [M5](M05-raw-data-lake.md) | Raw Data Lake (S3) | Estructura raw/curated/evidence/exports; inmutabilidad; lifecycle |
| [M6](M06-geospatial-core.md) | Geospatial Core | Grid H3, tablas cells y cell_features_*, cell_scores_current; PostGIS |
| [M7](M07-etl-normalization-workers.md) | ETL / Normalization Workers | Lambdas Python: parseo, enriquecimiento, curated + PostGIS; idempotencia |
| [M8](M08-quality-control-anomaly.md) | Quality Control & Anomaly | Checks GPS, duplicados, pesos, sensores; quality_flag, confidence_score |
| [M9](M09-impact-engine.md) | Impact Engine | Biodiversity, plastic risk, socioeconomic, blue carbon; scores por celda |
| [M10](M10-prioritization-portfolio.md) | Prioritization & Portfolio | Ranking v1, portfolio v2 con constraints; schedule/event/API trigger |
| [M11](M11-scenario-simulator.md) | Scenario Simulator | What-if: efecto por intervención, decaimiento, estacionalidad |
| [M12](M12-operations-module.md) | Operations (Campañas e intervenciones) | CRUD campañas, intervenciones, asignaciones; eventos a recálculos |
| [M13](M13-reporting-evidence-packs.md) | Reporting & Evidence Packs | Reportes y evidence packs; API → SQS → Lambda → S3 → descarga |
| [M14](M14-onda-notary-connector.md) | ONDA / Notary Connector | Notarización de evidence en ONDA/blockchain; onda_id, tx_hash |
| [M15](M15-observability-audit.md) | Observability & Audit | Logs, métricas, alarmas, CloudTrail, dashboards |
| [M16](M16-ui-frontend.md) | User Interface (UI / Frontend) | Cliente web: mapa H3, analytics, operaciones, reportes; React/Next.js; consume API y Auth |

---

## Diagrama de dependencias entre módulos

```mermaid
flowchart TB
  M0[M0 Principios]
  M4[M4 Data Contracts]
  M2[M2 Auth]
  M1[M1 API]
  M3[M3 Event Ingestion]
  M5[M5 Raw Data Lake]
  M6[M6 Geospatial Core]
  M7[M7 ETL Workers]
  M8[M8 Quality Control]
  M9[M9 Impact Engine]
  M10[M10 Prioritization]
  M11[M11 Scenario Simulator]
  M12[M12 Operations]
  M13[M13 Reporting]
  M14[M14 ONDA Notary]
  M15[M15 Observability]
  M16[M16 UI Frontend]

  M0 --> M1 & M3 & M5 & M6 & M7
  M4 --> M3 & M7 & M13
  M2 --> M1 & M16
  M1 --> M16
  M3 --> M5 & M7
  M5 --> M7 & M13
  M6 --> M7 & M9 & M10 & M11 & M12
  M7 --> M6 & M8 & M9
  M8 --> M7
  M9 --> M6 & M10 & M11
  M10 --> M12
  M11 --> M6
  M12 --> M3 & M13 & M14
  M13 --> M5 & M14
  M14 --> M5
  M15 --> M1 & M2 & M3 & M7 & M13
```

---

## Plan de desarrollo

El **plan de desarrollo** con entregables por módulo, dependencias, tests asociados y criterios de verificación para dar por completo cada entregable está en **[../plan-desarrollo/](../plan-desarrollo/)**.

- [01-dependencias-modulos.md](../plan-desarrollo/01-dependencias-modulos.md): grafo de dependencias, orden de fases y criterios de “módulo listo para integrar”.
- [02-entregables-verificacion.md](../plan-desarrollo/02-entregables-verificacion.md): entregables, tests y verificaciones por módulo (M0–M16).

---

## Origen

Esta documentación se ha generado a partir del documento de especificación por módulos del proyecto (**modulos.md**). Cada ficha amplía ese contenido con: organización del proyecto, desarrollo, componentes detallados, consideraciones y referencias cruzadas.

Para contribuir o extender un módulo, editar el archivo correspondiente en `docs/modulos/` y mantener la coherencia con M0 y M4.
