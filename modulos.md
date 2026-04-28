Vale. Te dejo un **“Engineering Blueprint”** por módulos, con el mismo estilo: **qué es**, **alcance**, **stack**, **cómo funciona**, **inputs/outputs**, **consideraciones**. Esto está escrito para que **Cursor + devs** puedan convertirlo en issues, carpetas y contratos.

---

# BLUE RESILIENCE OS — Módulos y especificación técnica

## M0. Principios del sistema

**Qué es**: plataforma de gobierno “data-to-decision” para contaminación plástica y resiliencia azul, basada en eventos, celdas geoespaciales y evidencia auditable.

**Reglas base**

* Todo lo que entra al sistema se trata como **evento**.
* Todo cálculo se proyecta a un **grid H3** (celdas) con **ventanas temporales**.
* Separación estricta:

  * **Raw immutable** (S3)
  * **Operational geo/time** (PostGIS)
  * **Evidence/exports** (S3 + hashes)
* Pipelines **event-driven**: API → SQS → Lambdas → DB/S3 → nuevas colas.

---

## M1. API Service (repo `blue-resilience-api`)

### Qué es

Servicio REST que expone los datos y acciones del sistema: mapa, celdas, scores, campañas, intervenciones, reportes y descargas de evidencia.

### Alcance

* Endpoints para:

  * Map view: capas por celda (risk, impact, priority, coverage)
  * Time slider: daily/weekly/monthly
  * Rankings: top cells / top regions / budget portfolios
  * Ops: crear campañas, intervenciones, asignaciones, estados
  * Reporting: solicitar generación, listar, descargar evidence packs
* Validación JWT y enforcement de permisos (ABAC).

### Stack (solo código)

* Node.js LTS + Express + TypeScript
* PostgreSQL + PostGIS (lecturas principalmente)
* Redis (cache de queries y rate limiting)
* OpenAPI (Swagger)
* Logging (pino/winston), metrics app-level

### Cómo funciona

* La API es **read-heavy** y debe responder rápido.
* Las operaciones “pesadas” (recalcular, simular, generar reportes) **no** se hacen aquí: se publican jobs a SQS.
* Para descargas: la API entrega **URLs firmadas** (si usáis S3 evidence) o stream desde storage si no.

### Inputs / Outputs

* Input: JWT (claims), params geo/time, requests ops.
* Output: JSON APIs, GeoJSON/tiles si lo necesitáis, links evidence.

### Consideraciones

* Evitar queries PostGIS monstruosas sin índices.
* Capa cache para mapas y rankings.
* Versionar endpoints (`/v1/...`).

---

## M2. Auth Service (repo `blue-resilience-auth`)

### Qué es

Servicio propio que gestiona usuarios/tenants/roles/permisos y emite tokens JWT.

### Alcance

* Registro/alta (admin-driven), login, refresh, logout
* Gestión de:

  * tenants (país, ministerio, región)
  * roles y scopes
  * ABAC claims (regiones/datasets permitidos)
* Publicación de JWKS para verificación por la API
* Revocación (refresh token + opcional denylist)

### Stack (solo código)

* Node.js + Express + TypeScript (o Python FastAPI si preferís)
* PostgreSQL (usuarios, tenants, roles, refresh tokens)
* Redis (rate limit, lockouts, OTP si hay MFA)
* Crypto: RS256 + rotación de claves (JWKS)

### Cómo funciona

* Emite JWT RS256 con claims:

  * `tenant_id`, `roles`, `scopes`, `regions_allowed`, `datasets_allowed`
* API valida JWT con JWKS sin llamadas internas.
* Refresh tokens persistidos y revocables.

### Consideraciones

* MFA (TOTP) opcional, pero recomendable para gov.
* Auditoría de accesos y cambios de permisos.

---

## M3. Event Ingestion Gateway (parte del sistema, no solo API)

### Qué es

Conjunto de endpoints y/o procesos que aceptan eventos de múltiples fuentes y los convierten a un **envelope estándar** que se manda a SQS.

### Alcance

* Tipos de evento:

  * `cleanup_logged` (app)
  * `iot_signal` (sensores)
  * `lab_result` (laboratorio)
  * `pmds_dataset_ingested` (federación/ODIS-like)
  * `intervention_created/updated`
* Validación de schema mínima + deduplicación básica.

### Stack

* Node.js (API) publica a SQS
* SQS `ingest-*` + DLQs
* (Opcional) Step Functions para flujos multi-etapa

### Cómo funciona

* Recibe → valida → asigna `event_id` → manda a cola correspondiente.
* No hace cálculos, solo enruta.

### Outputs

* Mensajes en SQS con el envelope común.

---

## M4. Data Contracts & Schemas (módulo transversal)

### Qué es

Definición formal de todos los payloads (eventos) + versionado de cambios.

### Alcance

* JSON Schema por tipo de evento (v1, v2…)
* Reglas de compatibilidad (backward compatible)
* Validación en ingestion y en workers

### Stack

* JSON Schema repository + CI checks
* (Opcional) generar typings TS y modelos Python

### Cómo funciona

* El sistema rechaza o enruta a DLQ si schema invalida.
* Versionar permite evolución sin romper pipelines.

---

## M5. Raw Data Lake (S3)

### Qué es

Almacenamiento inmutable de todo lo que entra y todo lo que se usa para evidencia.

### Alcance

* `s3://.../raw/` (eventos tal cual)
* `.../curated/` (normalizado)
* `.../evidence/` (packs para auditoría)
* `.../exports/` (descargas cliente)

### Stack

* S3 + KMS (si encriptáis)
* Lifecycle policies (cost control)

### Cómo funciona

* Ingest worker escribe raw.
* ETL workers escriben curated.
* Report/evidence workers escriben evidence/exports.

---

## M6. Geospatial Core (PostGIS + H3)

### Qué es

La capa que convierte señales y operaciones en métricas por **celda H3** y por tiempo.

### Alcance

* Definir grid H3 (resolución por país/escala)
* Tablas:

  * `cells` (geom, h3_id, región, flags)
  * `cell_features_{daily|weekly|monthly}`
  * `cell_scores_current`
* Índices geoespaciales y temporales

### Stack

* RDS PostgreSQL + PostGIS
* Librería H3 (en Python en ETL workers)

### Cómo funciona

* Eventos con geoloc → se asignan a H3.
* Se agregan métricas por ventana temporal.
* Se recalculan scores a demanda o por trigger.

---

## M7. ETL / Normalization Workers (Python Lambdas)

### Qué es

Workers que limpian, enriquecen y normalizan eventos para convertirlos en “features” utilizables.

### Alcance

* Parsear payloads por tipo
* Enriquecimiento:

  * región administrativa
  * condiciones meteo/oceanográficas si están disponibles
  * quality flags
* Escritura en curated S3 + PostGIS features

### Stack

* AWS Lambda Python
* SQS triggers + DLQ
* PostGIS + S3

### Cómo funciona

* Consume batch SQS → procesa idempotente → upsert features.

### Consideraciones

* Idempotencia (mismo evento no duplica)
* Manejo de fallos por item (partial batch failure)

---

## M8. Quality Control & Anomaly Detection (Python)

### Qué es

Capa de control de calidad para evitar basura/fraude y marcar incertidumbre.

### Alcance

* Checks:

  * GPS imposible / rutas raras
  * fotos duplicadas
  * pesos anómalos
  * sensores fuera de rango
* Output: `quality_flag`, `confidence_score`

### Stack

* Lambda Python (simple) o job dedicado si crece
* PostGIS/RDS para persistir flags

### Cómo funciona

* Se ejecuta en pipeline ETL o como etapa posterior.
* No bloquea siempre: puede “marcar” y permitir ingest con flags.

---

## M9. Impact Engine (Biodiversity + Plastic Risk + Socioeconomic)

### Qué es

Servicio/worker que calcula los componentes de impacto por celda y genera el “impact profile”.

### Alcance

* Componentes:

  * Biodiversity Impact Index (servicio interno; puede ser black box)
  * Plastic risk reduction (por material/tamaño/persistencia)
  * Socioeconomic relevance (turismo/pesca/población/infra)
  * Blue carbon proxy (hábitats carbono)
* Salida: features consolidadas y scores por celda

### Stack

* Lambda Python (si cabe) + PostGIS
* Si pesado: step + múltiples Lambdas por componente

### Cómo funciona

* Input: `cell_features_*`
* Output: `cell_impact_components_*` + `cell_scores_current`

---

## M10. Prioritization & Portfolio Builder

### Qué es

Módulo que responde “¿dónde actuar primero?” y arma portafolios con constraints (presupuesto, región, tipo).

### Alcance

* Ranking simple (v1): scoring ponderado
* Portfolio (v2): optimización con constraints
* Output: lista de celdas + tipo intervención + presupuesto recomendado

### Stack

* Lambda Python + SQS `prioritization-jobs`
* Persistencia en PostGIS/RDS

### Cómo funciona

* Se dispara:

  * por schedule (diario)
  * por cambios en features
  * por request API (usuario pide plan)

---

## M11. Scenario Simulator (What-if)

### Qué es

Simula escenarios: “si hacemos X intervenciones en estas celdas por N semanas, ¿cómo cambian riesgos/scores?”

### Alcance

* Modelos:

  * efecto esperado por tipo intervención
  * decaimiento temporal / estacionalidad básica
* Output: escenarios guardados + comparativa

### Stack

* Python (Lambda si cabe; si no, job segmentado con Step Functions)
* PostGIS para snapshots de resultados

### Cómo funciona

* Input: plan hipotético + baseline features
* Output: `scenario_results` + mapas comparativos

---

## M12. Operations Module (Campañas & Intervenciones)

### Qué es

Gestión operativa de lo que realmente se ejecuta (no solo análisis).

### Alcance

* CRUD:

  * campañas (objetivos, zonas, fechas)
  * intervenciones (tipo, proveedor, presupuesto, estado)
  * asignaciones y seguimiento
* Enlace con evidencia ONDA / MRV

### Stack

* API Node/Express (operacional)
* Postgres (tablas ops)
* SQS para disparar recalculos/reporting

### Cómo funciona

* Cambios en operaciones → evento → recalcular celdas afectadas.

---

## M13. Reporting & Evidence Packs

### Qué es

Genera reportes y bundles auditable/finance-ready para gobiernos e inversores.

### Alcance

* Reportes:

  * estado nacional/regional
  * before/after por campaña
  * trazabilidad por intervención
* Evidence pack incluye:

  * datasets usados (refs S3)
  * outputs (tablas/mapas)
  * hashes y versiones de modelos
  * referencias ONDA (si aplica)

### Stack

* Lambda Python (generación)
* S3 evidence/exports
* PostGIS/RDS para índices y metadatos

### Cómo funciona

* API solicita → job a SQS → lambda genera → API ofrece descarga.

---

## M14. ONDA / Notary Connector

### Qué es

Conector que registra la evidencia de acciones/resultados en el sistema ONDA/blockchain (si ya existe).

### Alcance

* Crear “notary job” por:

  * evento de cleanup verificado
  * cierre de campaña
  * emisión de report/evidence pack
* Persistir:

  * `onda_id`, `tx_hash`, `timestamp`, `evidence_hash`

### Stack

* SQS `notary-jobs`
* Lambda Python
* RDS para trazabilidad + S3 para evidence

### Cómo funciona

* Evidence pack → hash → notarización → referencia almacenada.

---

## M15. Observability & Audit (infra + app)

### Qué es

Monitoreo y auditoría operacional + compliance.

### Alcance

* Logs de:

  * API/auth
  * Lambdas (por job)
  * DLQs (alertas)
* Métricas:

  * lag en colas
  * tasa de fallos
  * latencia API
  * costes aproximados por pipeline

### Stack

* CloudWatch logs/metrics/alarms
* CloudTrail (infra audit)
* (Opcional) dashboards internos (Grafana si queréis)

