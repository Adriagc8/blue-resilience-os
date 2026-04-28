Plan de desarrollo por módulo — Blue Resilience OS

Enfoque y orden de fases

El desarrollo sigue el orden de dependencias entre módulos: primero fundamentos (M0, M4), luego entrada (M2, M1, M3), infra y core (M5, M6), workers (M7–M11), operaciones y reporting (M12–M14), observabilidad (M15) y por último la UI (M16) cuando API y Auth estén operativos. La observabilidad (M15) se puede ir incorporando desde las primeras fases en cada servicio.

El plan asume monorepo o repos separados según lo ya descrito en docs/modulos/; cada módulo tiene su doc en docs/modulos/Mxx-*.md como referencia.



Fase 0: Fundamentos (sin dependencias internas)

M0. Principios del sistema





Objetivo: Fijar y comunicar las reglas base; no hay código propio, solo documentación y criterios de diseño.



Tareas:





Confirmar y publicar M00-principios-sistema.md como referencia obligatoria.



Crear carpeta docs/adr/ y plantilla de ADR; redactar ADR-001 que cite M0 (eventos, grid H3, capas raw/operational/evidence, event-driven).



Crear checklist de onboarding (README o docs/onboarding.md): leer M0 y M4, configurar entorno local según guía.



Añadir en el README raíz (o en cada repo) una sección “Principios” con enlace a M0 y exigencia de cumplimiento para PRs.



Entregables: ADR-001, onboarding checklist, referencia M0 en README.



Duración estimada: 0,5–1 sprint (documentación y consenso).

M4. Data Contracts & Schemas





Objetivo: Tener schemas de eventos y envelope como fuente de verdad; CI de validación y opcional generación de tipos.



Tareas:





Crear repo o carpeta schemas/ con estructura: events/<tipo>/v1.json, envelope.json, CHANGELOG.md.



Definir envelope común (event_id, event_type, source, timestamp, schema_version, payload).



Implementar JSON Schema para cada tipo de evento: cleanup_logged, iot_signal, lab_result, pmds_dataset_ingested, intervention_created, intervention_updated (v1 mínimo).



Configurar CI (GitHub Actions o similar): validar todos los JSON Schema en cada PR.



Opcional: script para generar typings TypeScript (json-schema-to-typescript) y publicar o copiar a repos que consuman; opcional generación de modelos Python para workers.



Documentar reglas de compatibilidad (backward compatible) y proceso para añadir v2 de un evento.



Entregables: Repo/carpeta schemas, envelope + N eventos v1, CI de validación, CHANGELOG, doc de compatibilidad.



Duración estimada: 1–2 sprints.



Dependencias: Ninguna; recomendable en paralelo o justo después de M0.



Fase 1: Entrada (Auth, API, Ingestion)

M2. Auth Service





Objetivo: Servicio de identidad y emisión de JWT/JWKS para que M1 y M16 puedan autorizar requests.



Tareas:





Inicializar repo blue-resilience-auth: Node.js, Express, TypeScript, estructura según M02-auth-service.md.



Modelo de datos y migraciones: usuarios, tenants, roles, refresh_tokens; tablas de auditoría (logins, cambios de permisos).



Implementar login (credenciales → access + refresh token), refresh, logout (revocación de refresh).



Crypto: generación de par RS256, rotación de claves, endpoint JWKS público.



Endpoints de gestión (admin): CRUD usuarios, tenants, roles; asignación regions_allowed, datasets_allowed para ABAC.



Integrar Redis para rate limit y lockouts; opcional TOTP (MFA).



Tests unitarios e integración (login, refresh, JWKS); documentar claims del JWT para consumidores.



Docker Compose local (Postgres + Redis + Auth) y variables de entorno documentadas.



Entregables: Auth desplegable, JWKS accesible, JWT con claims documentados, Docker Compose y tests.



Duración estimada: 2–3 sprints.



Dependencias: Ninguna de otros módulos Blue OS.

M1. API Service





Objetivo: REST API para mapa, rankings, ops y reporting; solo lecturas y delegación de jobs pesados a SQS.



Tareas:





Inicializar repo blue-resilience-api: Express, TypeScript, estructura según M01-api-service.md.



Middleware de auth: validar JWT con JWKS (M2), extraer claims (tenant_id, roles, regions_allowed, datasets_allowed); ABAC en rutas sensibles.



Rutas /v1/map: capas por celda (risk, impact, priority, coverage), parámetros bbox, resolución, ventana temporal; respuestas GeoJSON o tiles según diseño.



Rutas /v1/rankings: top celdas, top regiones, portafolios; filtros por región/tenant.



Integración Redis: cache de respuestas de mapa y rankings (clave por params); TTL configurable.



Rutas /v1/ops: CRUD campañas, intervenciones, asignaciones (delegar a servicios que persistan en Postgres y publiquen a SQS si aplica).



Rutas /v1/reporting: solicitar generación (publicar a SQS report-jobs), listar reportes, obtener URL firmada de descarga.



Cliente SQS para publicar jobs (reporting, prioritization, etc.); no ejecutar trabajos pesados en la API.



OpenAPI (Swagger) actualizado; tests de integración con Auth mock o real.



Docker Compose local: API + Postgres + PostGIS + Redis; Apoyo en M2 para tokens.



Entregables: API con /v1/map, /v1/rankings, /v1/ops, /v1/reporting; auth con JWKS; cache Redis; OpenAPI; Docker Compose.



Duración estimada: 3–4 sprints.



Dependencias: M2 (JWT/JWKS); M6 puede simularse con datos de prueba hasta tener PostGIS real.

M3. Event Ingestion Gateway





Objetivo: Punto de entrada de eventos; validar, envolver y publicar a SQS.



Tareas:





Implementar endpoints (en API o servicio dedicado): POST para ingesta por tipo o endpoint único con event_type en body.



Validación contra schemas M4 (envelope + payload por tipo); respuestas 400 con detalle de errores; opcional envío a DLQ de mensajes inválidos.



Deduplicación: idempotency key o hash; no publicar duplicados.



Construcción del envelope estándar (event_id UUID, event_type, source, timestamp, schema_version, payload) y publicación a colas SQS ingest-* (una por tipo o una con atributos).



Configurar DLQ por cola; alertas cuando lleguen mensajes a DLQ (preparar para M15).



Tests: validación correcta/rechazo, dedup, formato de mensaje SQS.



Entregables: Endpoints de ingesta, validación con M4, publicación SQS, DLQ, tests.



Duración estimada: 1–2 sprints.



Dependencias: M4 (schemas); infra SQS disponible.



Fase 2: Infraestructura y núcleo de datos

M5. Raw Data Lake (S3)





Objetivo: Buckets y prefijos definidos; políticas de ciclo de vida y seguridad.



Tareas:





Definir buckets (o prefijos) en IaC (Terraform/CDK/CloudFormation): estructura raw/, curated/, evidence/, exports/ según M05-raw-data-lake.md.



Configurar versionado y cifrado (KMS) si aplica; políticas de bucket (bloqueo público, logs).



Lifecycle: reglas por prefijo (retención, transición a Glacier, expiración de exports).



IAM: roles para Lambdas (ingest, ETL, reporting) y para la API (lectura exports/evidence); documentar rutas y convenciones de nombres.



Documentar convención de rutas (ej. raw/events/{year}/{month}/{day}/{event_type}/{event_id}.json).



Entregables: IaC de S3, lifecycle, IAM, doc de rutas.



Duración estimada: 1 sprint.



Dependencias: Ninguna de otros módulos; puede adelantarse en paralelo a Fase 1.

M6. Geospatial Core





Objetivo: Modelo de datos PostGIS y grid H3 listo para que ETL e Impact Engine escriban y la API lea.



Tareas:





Provisionar RDS PostgreSQL con PostGIS (IaC); o usar instancia compartida con API.



Migraciones: tabla cells (geom, h3_id, región, flags); tablas cell_features_daily, cell_features_weekly, cell_features_monthly; tabla cell_scores_current; índices espaciales (GIST) y por (h3_id, ventana).



Definir resolución H3 por defecto (p. ej. 7) y documentar; opcional tabla de configuración por país/región.



Seed o script para generar celdas H3 de una zona piloto si se requiere pre-población.



Documentar esquema (columnas, tipos) para consumidores (M7, M9, M10, M11, M1).



Entregables: PostGIS con migraciones, índices, doc del modelo y resolución H3.



Duración estimada: 1–2 sprints.



Dependencias: Ninguna de otros módulos; la API puede mockear hasta tener datos.



Fase 3: Workers de datos e impacto

M7. ETL / Normalization Workers





Objetivo: Consumir colas ingest-, normalizar eventos y escribir en curated (S3) y cell_features_ (PostGIS).



Tareas:





Crear proyecto Lambda Python (repo workers o monorepo): handler que procesa batch SQS; partial batch failure (devolver IDs fallidos para DLQ).



Parsers por tipo de evento (cleanup_logged, iot_signal, lab_result, etc.) usando schemas M4; extracción de fecha, geoloc, métricas.



Enriquecimiento: lat/lon → h3_id (librería H3); lookup región administrativa; opcional quality flags (integración M8).



Writers: escritura en S3 curated (ruta por evento); upsert en cell_features_daily/weekly/monthly (ventana según timestamp).



Idempotencia: usar event_id (o clave compuesta) para no duplicar filas.



Configurar triggers SQS, timeouts, memoria; permisos IAM a S3 y PostGIS.



Tests unitarios (parsers, enriquecimiento) e integración con cola y BD de prueba.



Entregables: Lambdas ETL desplegadas, escritura en S3 y PostGIS, idempotencia y DLQ, tests.



Duración estimada: 2–3 sprints.



Dependencias: M3 (mensajes en SQS), M4 (schemas), M5 (S3), M6 (PostGIS).

M8. Quality Control & Anomaly Detection





Objetivo: Calcular quality_flag y confidence_score; no bloquear ingest por defecto.



Tareas:





Implementar checks: GPS (coordenadas posibles, saltos raros), duplicados (fotos/eventos), pesos anómalos, sensores fuera de rango.



Integración en pipeline: como paso dentro de M7 (enrichment) o Lambda separada que lee desde cola/PostGIS y actualiza flags.



Persistir quality_flag y confidence_score en PostGIS (tabla de eventos o columnas en cell_features).



Configuración: umbrales por check; opción de rechazar vs solo marcar por tipo de evento.



Tests con datos sintéticos (válidos, inválidos, borderline).



Entregables: Checks implementados, persistencia de flags, integración en pipeline, tests.



Duración estimada: 1–2 sprints.



Dependencias: M7 (datos normalizados o mismo pipeline).

M9. Impact Engine





Objetivo: Calcular componentes de impacto por celda y scores; escribir cell_impact_components_* y cell_scores_current.



Tareas:





Leer cell_features_* desde PostGIS para el conjunto de celdas a recalcular (todas o delta).



Implementar o integrar componentes: Biodiversity Impact Index, plastic risk reduction, socioeconomic relevance, blue carbon proxy (según datos disponibles).



Lógica de agregación: combinar componentes en score(s) por celda; versionar fórmula/modelo para evidence (M13).



Writer: upsert en cell_impact_components_* y cell_scores_current.



Trigger: EventBridge (schedule diario), evento por cambios en features o request API vía SQS; documentar disparadores.



Si el cálculo es pesado: dividir en Step Functions o varias Lambdas por componente.



Tests con datos de prueba y comprobación de consistencia de scores.



Entregables: Worker(s) Impact Engine, tablas actualizadas, triggers, doc de versionado de modelo.



Duración estimada: 2–3 sprints.



Dependencias: M6 (features y tablas de salida).

M10. Prioritization & Portfolio Builder





Objetivo: Rankings (v1) y portafolios con restricciones (v2); disparo por schedule, evento o API.



Tareas:





Ranking v1: leer cell_scores_current (y features si aplica), aplicar pesos, ordenar; guardar top celdas y top regiones en tablas/views.



Portfolio v2: modelo de optimización (presupuesto, regiones, tipos de intervención); solver (PuLP, OR-Tools u otro); salida: lista de celdas + tipo + presupuesto.



Cola SQS prioritization-jobs: la API publica cuando el usuario pide un plan; el worker consume y persiste resultado.



EventBridge: job diario para actualizar rankings globales.



Persistencia en PostGIS de resultados (rankings, portfolio_plans) con metadatos; la API lee para servir a la UI.



Tests con datos reducidos y comprobación de constraints.



Entregables: Lambdas/jobs de ranking y portfolio, SQS y schedule, tablas de resultados, tests.



Dependencias: M6 (scores), M1 (publicación de jobs desde API).

M11. Scenario Simulator





Objetivo: Simulaciones what-if; proyección de scores/riesgos ante intervenciones hipotéticas.



Tareas:





Modelos: efecto por tipo de intervención, decaimiento temporal, estacionalidad básica (parámetros configurables).



Simulador: dado plan hipotético (celdas + intervenciones + duración), iterar en pasos de tiempo y calcular scores proyectados.



Lectura de baseline desde PostGIS (cell_features_*, cell_scores_current); escritura de scenario_results y metadatos en PostGIS.



API: endpoint para solicitar simulación (publicar job) y para consultar resultado por job_id; la UI consumirá estos endpoints.



Tests con escenarios pequeños; documentar limitaciones (no predicción garantizada).



Entregables: Worker de simulación, tablas scenario_results, endpoints en API, tests.



Dependencias: M6, M1 (jobs y consulta).



Fase 4: Operaciones, reporting y notaría

M12. Operations Module





Objetivo: CRUD de campañas e intervenciones; eventos que disparen recálculos y reporting.



Tareas:





Modelo de datos: campañas (objetivos, zonas, fechas, estado), intervenciones (tipo, proveedor, presupuesto, campaña, celdas), asignaciones.



Endpoints en la API (o servicio dedicado): CRUD campañas, intervenciones, asignaciones; transiciones de estado.



Tras crear/actualizar: publicar evento (intervention_created/updated) a SQS para que M7/M9 reaccionen; al cerrar campaña, disparar job de reporting y notaría (M13, M14).



ABAC: filtrar por tenant y regions_allowed en listados y escrituras.



Campos o tablas para enlace ONDA/MRV (identificadores externos).



Tests de integración (API + BD + publicación SQS).



Entregables: Modelo ops, endpoints CRUD, publicación de eventos, integración con reporting/notary, tests.



Dependencias: M1 (API), M3 o publicación directa SQS; M13, M14 (disparo de jobs).

M13. Reporting & Evidence Packs





Objetivo: Generar reportes y evidence packs de forma asíncrona; API solicita, Lambda genera, API ofrece descarga.



Tareas:





Lambda (o job): consumir SQS report-jobs; parámetros (tipo, región, campaña, fechas); leer datos desde PostGIS y S3.



Tipos de reporte: estado nacional/regional, before/after por campaña, trazabilidad por intervención.



Evidence pack: recopilar refs a datasets (S3), outputs (tablas/mapas), hashes y versiones de modelos; generar manifest (JSON); escribir en S3 evidence/ y exports/.



Metadatos en BD: report_id, estado, ruta S3, fecha; la API lista y genera URL firmada para descarga.



Opcional: plantillas (PDF/HTML) para reportes legibles.



Publicar a notary-jobs (M14) al completar evidence pack si está habilitado.



Tests con datos de prueba y comprobación de hashes y estructura del pack.



Entregables: Lambda de reporting, escritura en S3 y BD, integración con API (solicitud + listado + descarga) y con M14, tests.



Dependencias: M1 (jobs y descarga), M5 (S3), M6/M12 (datos), M14 (opcional).

M14. ONDA / Notary Connector





Objetivo: Registrar evidencia en ONDA/blockchain cuando corresponda; persistir onda_id, tx_hash, evidence_hash.



Tareas:





Lambda que consume SQS notary-jobs; mensajes con tipo (cleanup_verified, campaign_closed, report_emitted) y referencia (event_id, report_id, campaign_id, ruta S3).



Calcular evidence_hash del pack si aplica; preparar payload según contrato ONDA (API o blockchain).



Llamar a ONDA (o mock si no existe); persistir en RDS: onda_id, tx_hash, timestamp, evidence_hash, referencia interna.



Configurar reintentos y DLQ si ONDA no está disponible; documentar contrato con ONDA.



Publicación de notary-jobs desde M7 (cleanup verificado), M12 (cierre campaña), M13 (report generado).



Tests con mock de ONDA.



Entregables: Lambda notary, tabla de trazabilidad, integración con publicadores, doc de contrato ONDA.



Dependencias: M13 (evidence pack); M12, M7 para disparos.



Fase 5: Observabilidad y UI

M15. Observability & Audit





Objetivo: Logs, métricas, alarmas y auditoría operativa en todos los servicios.



Tareas:





IaC: CloudWatch log groups por servicio/Lambda; retención; alarmas (lag SQS, errores Lambda, latencia API); SNS para notificaciones.



DLQ: alarma cuando lleguen mensajes a cualquier DLQ; runbook de revisión.



CloudTrail habilitado para auditoría de infraestructura.



En cada servicio (API, Auth, Lambdas): logging estructurado (JSON, correlation_id si aplica); métricas custom si aportan (eventos procesados, errores por tipo).



Opcional: dashboard unificado (Grafana o CloudWatch) con salud API, colas, Lambdas.



Documentar políticas de retención y qué no loguear (PII, secretos).



Entregables: Log groups, alarmas, CloudTrail, logging en servicios, doc de observabilidad.



Dependencias: Ninguna bloqueante; puede aplicarse de forma incremental por servicio desde Fase 1.



Nota: Implementar en paralelo al desarrollo de cada módulo, no solo al final.

M16. User Interface (UI / Frontend)





Objetivo: Aplicación web que consuma API y Auth para mapa, analytics, operaciones y reportes.



Tareas:





Inicializar repo blue-resilience-ui: Next.js, React, TypeScript, estructura por features según M16-ui-frontend.md.



Auth: página de login (redirigir a M2), callback, almacenamiento seguro de JWT (memory o cookie), envío en requests; refresh antes de expiración.



API client: funciones por dominio (map, rankings, campaigns, reporting); base URL y Auth desde env; manejo 401 y refresh.



Geo Dashboard: mapa (Mapbox o deck.gl), capas H3 (plastic pressure, biodiversity, socioeconomic, priority, coverage); filtros (región, campaña, tiempo); panel de detalle al seleccionar celda.



Analytics: vistas de rankings, gráficos temporales, comparativas before/after, KPIs agregados (datos vía API).



Operations: formularios y listados de campañas e intervenciones; CRUD; selección de zonas; estados y seguimiento.



Reporting: formulario de solicitud, polling de estado del job, descarga cuando esté listo (URL firmada).



Estado global (Zustand o Redux) y TanStack Query para cache; componentes reutilizables (Tailwind + Radix/Shadcn).



Tests E2E (login, mapa, una operación CRUD, solicitud de reporte) y accesibilidad básica.



Docker para build y despliegue estático o SSR.



Entregables: UI desplegable con las cuatro áreas (dashboard, analytics, operations, reporting), auth integrada, tests E2E.



Duración estimada: 3–4 sprints.



Dependencias: M1 y M2 operativos (al menos endpoints necesarios para login, mapa, rankings, ops, reporting).



Resumen de fases y dependencias

flowchart LR
  subgraph Fase0 [Fase 0]
    M0[M0 Principios]
    M4[M4 Schemas]
  end
  subgraph Fase1 [Fase 1]
    M2[M2 Auth]
    M1[M1 API]
    M3[M3 Ingestion]
  end
  subgraph Fase2 [Fase 2]
    M5[M5 S3]
    M6[M6 PostGIS]
  end
  subgraph Fase3 [Fase 3]
    M7[M7 ETL]
    M8[M8 QC]
    M9[M9 Impact]
    M10[M10 Prior]
    M11[M11 Scenario]
  end
  subgraph Fase4 [Fase 4]
    M12[M12 Ops]
    M13[M13 Reporting]
    M14[M14 ONDA]
  end
  subgraph Fase5 [Fase 5]
    M15[M15 Observ]
    M16[M16 UI]
  end

  M0 --> M1
  M4 --> M3
  M2 --> M1
  M2 --> M16
  M1 --> M16
  M3 --> M7
  M5 --> M7
  M6 --> M7
  M6 --> M9
  M7 --> M9
  M9 --> M10
  M6 --> M10
  M6 --> M11
  M1 --> M12
  M12 --> M13
  M13 --> M14
  M15 -.-> M1
  M15 -.-> M2





Fase 0: M0 + M4 (en paralelo o M4 tras M0).



Fase 1: M2 primero; luego M1 (con M2); M3 cuando M4 esté listo.



Fase 2: M5 y M6 en paralelo; no bloquean Fase 1 pero son necesarios para M7.



Fase 3: M7 tras M3, M5, M6; M8 con o después de M7; M9 tras M6 (y M7 si las features vienen de ETL); M10 y M11 tras M6/M9.



Fase 4: M12 cuando la API tenga rutas ops; M13 cuando M12 y M5 estén listos; M14 cuando M13 genere evidence.



Fase 5: M15 de forma incremental desde Fase 1; M16 cuando M1 y M2 permitan login y al menos mapa/rankings.



Entregables transversales





CI/CD: Pipeline por repo (test, build, deploy a dev/staging); variables y secretos en gestor de secretos.



Entornos: Al menos dev (local/Docker) y un entorno compartido (staging) para integrar API, Auth, UI y workers.



Documentación: Cada módulo mantiene actualizado su doc en docs/modulos/; OpenAPI de la API publicada; runbooks para DLQ y alarmas (M15).



Criterios de “módulo completado”

Para dar por cerrado el desarrollo de un módulo en una fase:





Tests automatizados (unitarios y/o integración) pasando.



Documentación del módulo actualizada (y ADR si hay decisiones relevantes).



Integración con dependientes probada (o contrato/API estable documentado).



Despliegue en entorno de integración (staging) sin bloqueos conocidos.

