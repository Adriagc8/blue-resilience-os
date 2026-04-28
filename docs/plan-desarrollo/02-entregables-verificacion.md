# Entregables, tests y verificación por módulo

Para cada módulo se listan: **entregables**, **tests asociados** y **criterios de verificación** para dar por completo cada entregable. Solo cuando todos los criterios de un entregable se cumplen, ese entregable se considera cerrado.

---

## M0. Principios del sistema

| ID | Entregable | Tests asociados | Verificación (entregable completo) |
|----|------------|------------------|------------------------------------|
| M0.1 | Documento M00-principios-sistema.md publicado y referenciado como obligatorio | N/A (doc) | 1) El doc existe en docs/modulos/. 2) README raíz o de cada repo enlaza a M0. 3) Revisión de PR exige cumplimiento de M0 cuando aplique. |
| M0.2 | ADR-001 que registra adopción de principios (eventos, grid H3, capas, event-driven) | N/A (doc) | 1) docs/adr/ existe con plantilla. 2) ADR-001 describe decisiones y cita M0. 3) Está enlazado desde README o docs. |
| M0.3 | Checklist de onboarding (docs/onboarding.md o equivalente) | N/A (doc) | 1) Incluye “leer M0 y M4”. 2) Incluye pasos para configurar entorno local. 3) Accesible desde documentación raíz. |
| M0.4 | Sección “Principios” en README con enlace a M0 y exigencia para PRs | N/A (doc) | 1) README tiene sección que enlaza a M0. 2) CONTRIBUTING o descripción de PR indica que los cambios deben alinearse con M0. |

---

## M4. Data Contracts & Schemas

| ID | Entregable | Tests asociados | Verificación (entregable completo) |
|----|------------|------------------|------------------------------------|
| M4.1 | Repo/carpeta schemas con estructura events/, envelope.json, CHANGELOG.md | CI: validación de todos los JSON Schema | 1) Estructura existe. 2) envelope.json es JSON Schema válido. 3) CI valida todos los schemas en events/ y pasa en PR. |
| M4.2 | Envelope estándar definido (event_id, event_type, source, timestamp, schema_version, payload) | Test unitario/CI: validar documento de ejemplo contra envelope.json | 1) envelope.json define los campos indicados. 2) Al menos un ejemplo válido pasa la validación. |
| M4.3 | JSON Schema v1 por tipo: cleanup_logged, iot_signal, lab_result, pmds_dataset_ingested, intervention_created, intervention_updated | CI: validar cada schema; test con payload de ejemplo por tipo | 1) Existe events/<tipo>/v1.json para cada tipo. 2) Cada schema es válido (draft-07 o 2020-12). 3) Un payload de ejemplo por tipo valida correctamente. |
| M4.4 | CI de validación en cada PR (validate.yml o equivalente) | Pipeline CI | 1) El job corre en cada PR. 2) Fallar si algún schema es inválido o no existe. |
| M4.5 | Documentación de reglas de compatibilidad y proceso para v2 | N/A (doc) | 1) CHANGELOG o doc describe política backward-compatible. 2) Proceso para añadir v2 de un evento está documentado. |
| M4.6 | (Opcional) Script generación typings TS y/o modelos Python | Test: typings generados compilan/importan sin error | 1) Script ejecutable. 2) Salida usada o publicada; si hay test de import, pasa. |

---

## M2. Auth Service

| ID | Entregable | Tests asociados | Verificación (entregable completo) |
|----|------------|------------------|------------------------------------|
| M2.1 | Repo blue-resilience-auth con Express, TypeScript y estructura según M02 | Tests unitarios de rutas (login, refresh, logout) con mocks | 1) Repo inicializado. 2) Estructura de carpetas alineada con doc. 3) Tests de rutas pasan. |
| M2.2 | Modelo de datos y migraciones: usuarios, tenants, roles, refresh_tokens, auditoría | Tests de integración: crear usuario, login, refresh, logout; comprobar persistencia | 1) Migraciones aplican sin error. 2) Login persiste refresh_token. 3) Logout invalida refresh. 4) Auditoría registra login y cambios de permisos. |
| M2.3 | Login, refresh, logout con JWT RS256 y JWKS público | Tests: login devuelve access+refresh; refresh devuelve nuevo access; JWKS endpoint devuelve claves válidas | 1) Login 200 con access_token y refresh_token. 2) Refresh con token válido devuelve nuevo access. 3) GET /.well-known/jwks.json (o equivalente) devuelve JSON con claves. 4) Token firmado verifica con JWKS. |
| M2.4 | Endpoints admin: CRUD usuarios, tenants, roles; regions_allowed, datasets_allowed | Tests de integración: CRUD completo y comprobación de claims en JWT | 1) CRUD operativo con auth admin. 2) JWT emitido tras login incluye tenant_id, roles, regions_allowed, datasets_allowed. |
| M2.5 | Redis: rate limit y lockouts | Test: N intentos fallidos activan lockout; respuesta 429 o equivalente | 1) Configuración Redis documentada. 2) Test que simula intentos fallidos y verifica bloqueo temporal. |
| M2.6 | Docker Compose local (Postgres + Redis + Auth) y variables de entorno documentadas | Test E2E o integración: levantar stack y login exitoso | 1) docker-compose up deja Auth operativo. 2) Variables documentadas en README o .env.example. 3) Login contra servicio local exitoso. |

---

## M1. API Service

| ID | Entregable | Tests asociados | Verificación (entregable completo) |
|----|------------|------------------|------------------------------------|
| M1.1 | Repo blue-resilience-api con Express, TypeScript y estructura según M01 | Tests unitarios de servicios y rutas con mocks | 1) Repo y estructura listos. 2) Tests unitarios pasan. |
| M1.2 | Middleware auth: validar JWT con JWKS (M2), extraer claims, ABAC | Tests integración: request sin token 401; token válido 200 y claims en contexto; token con regiones limitadas filtra datos | 1) Sin Authorization header → 401. 2) JWT válido (firmado con JWKS M2) → 200 y claims disponibles. 3) Test ABAC: usuario con regions_allowed restringido solo ve datos permitidos. |
| M1.3 | Rutas /v1/map: capas por celda, bbox, resolución, ventana temporal; respuesta GeoJSON o tiles | Tests integración: GET con params válidos devuelve 200 y estructura esperada; filtro por región respeta ABAC | 1) Endpoint documentado en OpenAPI. 2) Respuesta con estructura acordada (GeoJSON/tiles). 3) Filtros aplicados. |
| M1.4 | Rutas /v1/rankings: top celdas, top regiones, portafolios | Tests integración: listados con filtros; respuesta con formato esperado | 1) Endpoints operativos. 2) Datos filtrados por tenant/región. |
| M1.5 | Redis: cache de respuestas mapa y rankings; TTL configurable | Test: segunda petición idéntica no llama a BD (o métrica de cache hit) | 1) Redis configurado. 2) Test o verificación manual de cache hit en peticiones repetidas. |
| M1.6 | Rutas /v1/ops: CRUD campañas, intervenciones, asignaciones | Tests integración: crear, leer, actualizar, listar con JWT; publicar evento a SQS al crear/actualizar (mock o integración) | 1) CRUD completo. 2) Evento a SQS (o mock) al persistir campaña/intervención. |
| M1.7 | Rutas /v1/reporting: solicitar generación, listar, URL firmada descarga | Tests: solicitud crea job y devuelve id; listado incluye estado; descarga devuelve URL firmada cuando estado=completed | 1) POST crea job (publica a SQS). 2) GET list devuelve reportes del tenant. 3) GET descarga con estado completed devuelve URL firmada válida. |
| M1.8 | OpenAPI (Swagger) actualizado | CI: build de OpenAPI sin errores; opcional tests de contrato | 1) openapi.yaml o equivalente actualizado. 2) Endpoints documentados. |
| M1.9 | Docker Compose local: API + Postgres + PostGIS + Redis | Test integración: API responde con BD y Redis; opcional con M2 para JWT real | 1) Stack levanta correctamente. 2) Al menos un flujo (map o rankings) responde 200. |

---

## M3. Event Ingestion Gateway

| ID | Entregable | Tests asociados | Verificación (entregable completo) |
|----|------------|------------------|------------------------------------|
| M3.1 | Endpoints POST para ingesta (por tipo o único con event_type en body) | Tests integración: POST con payload válido 202 y mensaje en SQS; payload inválido 400 con detalle | 1) Payload válido según M4 → 202 y mensaje en cola (mock SQS o real). 2) Payload inválido → 400 y mensaje de error sin publicar. |
| M3.2 | Validación contra schemas M4 (envelope + payload por tipo) | Tests unitarios: cada tipo de evento válido/inválido; schema faltante o campo erróneo rechazado | 1) Todos los tipos definidos en M4 aceptados si válidos. 2) Campos requeridos faltantes o tipos incorrectos → rechazo. |
| M3.3 | Deduplicación (idempotency key o hash); no publicar duplicados | Test: dos POST idénticos con misma idempotency key; solo un mensaje en SQS | 1) Mecanismo de dedup documentado. 2) Test verifica un solo mensaje para misma clave. |
| M3.4 | Envelope estándar y publicación a colas SQS ingest-* | Test: mensaje en cola contiene event_id, event_type, source, timestamp, schema_version, payload | 1) Estructura del mensaje coincide con envelope. 2) Cola correcta según tipo (o atributo). |
| M3.5 | DLQ configurada por cola; documentación para alertas (M15) | Test: mensaje inválido o fallo controlado termina en DLQ (o mock) | 1) DLQ configurada en IaC. 2) Comportamiento documentado para M15. |

---

## M5. Raw Data Lake (S3)

| ID | Entregable | Tests asociados | Verificación (entregable completo) |
|----|------------|------------------|------------------------------------|
| M5.1 | IaC: buckets o prefijos raw/, curated/, evidence/, exports/ | Test: apply de IaC crea recursos; políticas de bucket bloquean acceso público | 1) Recursos creados en entorno de prueba. 2) Acceso público denegado. |
| M5.2 | Versionado y cifrado (KMS) si aplica; políticas de bucket | Revisión/checklist | 1) Opciones documentadas y aplicadas según normativa. 2) Políticas documentadas. |
| M5.3 | Lifecycle por prefijo (retención, transición, expiración exports) | Revisión IaC | 1) Reglas de lifecycle definidas. 2) Documentadas en doc del módulo. |
| M5.4 | IAM: roles para Lambdas (ingest, ETL, reporting) y API (lectura exports/evidence) | Test: rol Lambda puede escribir en raw/curated y leer; API puede leer evidence/exports (o policy documentada) | 1) Roles definidos en IaC. 2) Permisos verificados en test o manualmente. |
| M5.5 | Documentación de convención de rutas (ej. raw/events/...) | N/A (doc) | 1) docs/modulos/M05 o doc de data lake describe rutas. 2) Ejemplos de rutas por tipo. |

---

## M6. Geospatial Core

| ID | Entregable | Tests asociados | Verificación (entregable completo) |
|----|------------|------------------|------------------------------------|
| M6.1 | RDS PostgreSQL + PostGIS provisionado (IaC o doc) | Test: conexión y extensión PostGIS habilitada | 1) Instancia accesible. 2) SELECT postgis_version() responde. |
| M6.2 | Migraciones: cells, cell_features_daily/weekly/monthly, cell_scores_current | Tests: migraciones aplican; inserts/selects por tabla; índices existen | 1) Migraciones aplican sin error. 2) Esquema coincide con doc. 3) Índices GIST y por (h3_id, ventana) creados. |
| M6.3 | Resolución H3 por defecto documentada; opcional tabla de configuración por región | N/A o test de config | 1) Valor por defecto (ej. 7) documentado. 2) Si hay tabla de config, test de lectura. |
| M6.4 | Documentación del esquema (columnas, tipos) para M7, M9, M10, M11, M1 | N/A (doc) | 1) docs/modulos/M06 o geospatial-model describe tablas y columnas. 2) Consumidores pueden implementar contra doc. |
| M6.5 | (Opcional) Seed o script para celdas H3 zona piloto | Test: script ejecuta y rellena cells para zona dada | 1) Script documentado. 2) Ejecución sin error y filas en cells. |

---

## M7. ETL / Normalization Workers

| ID | Entregable | Tests asociados | Verificación (entregable completo) |
|----|------------|------------------|------------------------------------|
| M7.1 | Lambda(s) Python: handler con batch SQS; partial batch failure (IDs fallidos a DLQ) | Test integración: batch con un mensaje inválido; mensaje válido procesado, inválido en DLQ | 1) Comportamiento partial batch documentado. 2) Test verifica que solo fallidos vuelven a cola/DLQ. |
| M7.2 | Parsers por tipo de evento según M4; extracción fecha, geoloc, métricas | Tests unitarios: cada parser con payload válido e inválido; salida normalizada correcta | 1) Todos los tipos M4 tienen parser. 2) Salida tiene campos esperados (fecha, h3_id, métricas). |
| M7.3 | Enriquecimiento: lat/lon → h3_id, región administrativa; opcional quality (M8) | Tests unitarios: coordenadas → h3_id correcto; región asignada cuando hay lookup | 1) Librería H3 integrada. 2) Tests con coordenadas conocidas. |
| M7.4 | Writers: S3 curated (ruta por evento); upsert cell_features_* por ventana | Tests integración: evento de prueba → archivo en S3 y filas en cell_features_*; idempotencia: mismo event_id no duplica | 1) Escritura S3 con convención de rutas. 2) Upsert en PostGIS correcto. 3) Reenvío mismo event_id no crea duplicados. |
| M7.5 | Triggers SQS, timeouts, memoria, IAM a S3 y PostGIS | Test E2E: publicar mensaje en cola ingest → Lambda procesa y escribe | 1) Lambda se dispara con mensaje. 2) Permisos suficientes para S3 y PostGIS. |

---

## M8. Quality Control & Anomaly Detection

| ID | Entregable | Tests asociados | Verificación (entregable completo) |
|----|------------|------------------|------------------------------------|
| M8.1 | Checks: GPS imposible/saltos, duplicados, pesos anómalos, sensores fuera de rango | Tests unitarios: por check, datos válidos pasan; datos inválidos marcan quality_flag/confidence correctos | 1) Cada check implementado. 2) Casos válidos e inválidos cubiertos. |
| M8.2 | Integración en pipeline (dentro de M7 o Lambda separada) | Test integración: evento con dato anómalo → quality_flag y confidence_score persistidos | 1) Flags escritos en PostGIS (o tabla acordada). 2) No bloquea ingest por defecto (configurable). |
| M8.3 | Configuración de umbrales y opción rechazar vs marcar | Documentación y test con config rechazo | 1) Config documentada. 2) Test con rechazo activo verifica que evento no sigue. |
| M8.4 | Tests con datos sintéticos (válidos, inválidos, borderline) | Suite de tests con fixtures | 1) Al menos un caso por categoría. 2) Suite pasa en CI. |

---

## M9. Impact Engine

| ID | Entregable | Tests asociados | Verificación (entregable completo) |
|----|------------|------------------|------------------------------------|
| M9.1 | Lectura cell_features_* desde PostGIS para celdas a recalcular | Test integración: datos de prueba en features → engine lee correctamente | 1) Query por ventana y/o celdas. 2) Datos usados en cálculo. |
| M9.2 | Componentes: Biodiversity, plastic risk, socioeconomic, blue carbon (según datos) | Tests unitarios: cada componente con inputs fijos devuelve salida esperada o mock | 1) Cada componente implementado o mockeado. 2) Salida con formato documentado. |
| M9.3 | Agregación en score(s) por celda; versionado de fórmula para M13 | Test: scores calculados y escritos en cell_scores_current; versión en metadatos si aplica | 1) Upsert en cell_impact_components_* y cell_scores_current. 2) Versión de modelo documentada o guardada. |
| M9.4 | Triggers: EventBridge (schedule), SQS (request API), evento por cambios | Test: invocación por trigger produce recálculo (o test con invocación directa) | 1) Al menos un trigger configurado. 2) Ejecución verifica escritura de scores. |
| M9.5 | Tests con datos de prueba y consistencia de scores | Suite de tests con fixtures | 1) Misma entrada produce misma salida (determinismo). 2) Límites y bordes cubiertos. |

---

## M10. Prioritization & Portfolio Builder

| ID | Entregable | Tests asociados | Verificación (entregable completo) |
|----|------------|------------------|------------------------------------|
| M10.1 | Ranking v1: lectura cell_scores_current, pesos, ordenación; persistencia top celdas/regiones | Test: datos de scores → ranking generado y guardado; formato correcto | 1) Tabla o view de rankings actualizada. 2) API puede leer (test M1 o integración). |
| M10.2 | Portfolio v2: optimización con constraints (presupuesto, región, tipo); solver; salida celdas + tipo + presupuesto | Test: inputs con constraints → salida factible y cumple restricciones | 1) Solver integrado. 2) Test verifica que resultado respeta presupuesto y filtros. |
| M10.3 | Cola SQS prioritization-jobs; worker consume y persiste resultado | Test integración: API publica job → worker procesa y guarda; API devuelve resultado por job_id | 1) Flujo completo documentado. 2) Estado del job consultable. |
| M10.4 | EventBridge job diario para rankings globales | Test o verificación: schedule configurado; al menos una ejecución exitosa en entorno de prueba | 1) Regla EventBridge documentada. 2) Rankings actualizados. |
| M10.5 | Tests con datos reducidos y comprobación de constraints | Suite de tests | 1) Casos con y sin solución. 2) Constraints verificados en asserts. |

---

## M11. Scenario Simulator

| ID | Entregable | Tests asociados | Verificación (entregable completo) |
|----|------------|------------------|------------------------------------|
| M11.1 | Modelos: efecto por intervención, decaimiento, estacionalidad (parámetros configurables) | Tests unitarios: modelo con inputs fijos da salida esperada | 1) Parámetros documentados. 2) Tests con valores conocidos. |
| M11.2 | Simulador: plan hipotético → proyección por pasos de tiempo; escritura scenario_results | Test integración: plan pequeño → resultados en PostGIS; estructura correcta | 1) Tabla scenario_results con columnas esperadas. 2) Metadatos de escenario guardados. |
| M11.3 | API: endpoint solicitar simulación (job) y consultar resultado por job_id | Tests: POST crea job; GET estado y resultado cuando completed | 1) Contrato de API documentado. 2) Tests de integración API + worker. |
| M11.4 | Documentación de limitaciones (what-if, no predicción garantizada) | N/A (doc) | 1) Doc o comentarios en código. 2) UI/reportes pueden advertir al usuario. |

---

## M12. Operations Module

| ID | Entregable | Tests asociados | Verificación (entregable completo) |
|----|------------|------------------|------------------------------------|
| M12.1 | Modelo de datos: campañas, intervenciones, asignaciones; migraciones | Tests: CRUD en BD; integridad referencial | 1) Migraciones aplican. 2) Relaciones y estados documentados. |
| M12.2 | Endpoints API CRUD campañas, intervenciones, asignaciones; transiciones de estado | Tests integración: crear, editar, listar, filtrar por tenant; ABAC aplicado | 1) Todos los endpoints operativos. 2) Usuario solo ve sus tenant/regiones. |
| M12.3 | Publicación evento intervention_created/updated a SQS al crear/actualizar; al cerrar campaña disparar reporting y notary | Test: crear intervención → mensaje en SQS; cerrar campaña → job reporting (mock o real) | 1) Eventos publicados con payload correcto. 2) Cierre de campaña dispara M13/M14 según diseño. |
| M12.4 | Campos/tablas para enlace ONDA/MRV | Revisión de esquema y doc | 1) Campos documentados. 2) M14 puede persistir referencias. |
| M12.5 | Tests integración API + BD + SQS | Suite pasando en CI | 1) Flujos principales cubiertos. 2) Sin regresiones. |

---

## M13. Reporting & Evidence Packs

| ID | Entregable | Tests asociados | Verificación (entregable completo) |
|----|------------|------------------|------------------------------------|
| M13.1 | Lambda consumidora SQS report-jobs; parámetros tipo, región, campaña, fechas | Test: mensaje con parámetros → Lambda ejecuta y lee datos PostGIS/S3 | 1) Handler procesa mensaje. 2) Datos correctos para tipo de reporte. |
| M13.2 | Tipos de reporte: nacional/regional, before/after campaña, trazabilidad intervención | Tests con datos de prueba: cada tipo genera salida esperada | 1) Cada tipo implementado. 2) Contenido mínimo verificado (ej. presencia de secciones o campos). |
| M13.3 | Evidence pack: refs datasets (S3), outputs, hashes, versiones modelos; manifest JSON; escritura S3 evidence/ y exports/ | Test: generación produce archivos en S3; manifest tiene hashes y refs; hashes verificables | 1) Estructura del pack documentada. 2) Manifest válido. 3) Hash de archivo coincide con manifest. |
| M13.4 | Metadatos en BD: report_id, estado, ruta S3; API lista y genera URL firmada | Test: report completado → GET descarga devuelve URL válida; listado filtra por tenant | 1) Estado actualizado a completed. 2) URL firmada con expiración. |
| M13.5 | Publicación a notary-jobs (M14) al completar si habilitado | Test integración o mock: report completed → mensaje a notary-jobs | 1) Configurable. 2) Mensaje con referencia correcta. |
| M13.6 | Tests con datos de prueba y verificación hashes/estructura pack | Suite en CI | 1) Pack generado en test. 2) Validación de estructura y hashes automatizada. |

---

## M14. ONDA / Notary Connector

| ID | Entregable | Tests asociados | Verificación (entregable completo) |
|----|------------|------------------|------------------------------------|
| M14.1 | Lambda consumidora SQS notary-jobs; tipos cleanup_verified, campaign_closed, report_emitted | Test: mensaje por tipo → Lambda procesa y llama a cliente ONDA (mock) | 1) Handler por tipo o dispatch. 2) Payload según contrato ONDA. |
| M14.2 | Cálculo evidence_hash; persistencia onda_id, tx_hash, timestamp, evidence_hash en RDS | Test integración: mock ONDA devuelve ids → se persisten en tabla de trazabilidad | 1) Tabla notary_records (o equivalente). 2) Campos guardados correctamente. |
| M14.3 | Reintentos y DLQ si ONDA no disponible; documentación contrato ONDA | Test: fallo de ONDA → reintento o DLQ; doc con contrato | 1) Comportamiento documentado. 2) Tests con mock que falla. |
| M14.4 | Publicación notary-jobs desde M7, M12, M13 según diseño | Revisión de código y doc | 1) Puntos de publicación documentados. 2) Payload consistente. |
| M14.5 | Tests con mock de ONDA | Suite en CI | 1) Mock devuelve respuesta exitosa. 2) Lambda persiste y no lanza. |

---

## M15. Observability & Audit

| ID | Entregable | Tests asociados | Verificación (entregable completo) |
|----|------------|------------------|------------------------------------|
| M15.1 | IaC: CloudWatch log groups por servicio/Lambda; retención; alarmas (lag SQS, errores Lambda, latencia API); SNS | Test: deploy crea recursos; alarma en estado correcto con métrica de prueba | 1) Log groups creados. 2) Alarmas definidas. 3) SNS topic configurado. |
| M15.2 | Alarma cuando mensajes en DLQ | Test o verificación manual: mensaje en DLQ → alarma ALARM (o notificación) | 1) Configuración documentada. 2) Runbook de revisión DLQ. |
| M15.3 | CloudTrail habilitado para auditoría infra | Revisión de configuración | 1) CloudTrail activo en cuenta/cuentas. 2) Doc de uso para auditoría. |
| M15.4 | Logging estructurado (JSON, correlation_id) en API, Auth, Lambdas | Revisión de código y muestra de logs | 1) Formato JSON. 2) Campos mínimos documentados. 3) Sin PII/secretos en logs. |
| M15.5 | Documentación políticas retención y qué no loguear | docs/modulos/M15 o doc de observabilidad | 1) Retención por tipo. 2) Lista de exclusiones (PII, tokens). |
| M15.6 | (Opcional) Dashboard unificado | Revisión | 1) Dashboard creado. 2) Métricas clave visibles. |

---

## M16. User Interface (UI / Frontend)

| ID | Entregable | Tests asociados | Verificación (entregable completo) |
|----|------------|------------------|------------------------------------|
| M16.1 | Repo blue-resilience-ui: Next.js, React, TypeScript; estructura por features (dashboard, analytics, operations, reporting) | Tests unitarios de componentes y hooks | 1) Repo y estructura según M16 doc. 2) Build sin errores. |
| M16.2 | Auth: login (redirige M2), callback, almacenamiento JWT seguro, envío en requests, refresh | Test E2E o integración: flujo login → token en requests; refresh ante 401 | 1) Login redirige y vuelve con tokens. 2) Requests a API llevan Authorization. 3) Refresh automático verificado. |
| M16.3 | API client por dominio (map, rankings, campaigns, reporting); base URL y Auth desde env; manejo 401 | Tests: llamadas con token mock; 401 dispara refresh o logout | 1) Funciones por dominio. 2) Headers y manejo de errores. |
| M16.4 | Geo Dashboard: mapa, capas H3, filtros (región, campaña, tiempo), panel detalle celda | Test E2E: cargar mapa, activar capa, seleccionar celda, ver panel | 1) Mapa renderiza. 2) Capas y filtros operativos. 3) Detalle de celda muestra datos. |
| M16.5 | Analytics: rankings, gráficos temporales, comparativas before/after, KPIs | Test: vistas cargan datos desde API (mock o real); sin errores de render | 1) Vistas implementadas. 2) Datos mostrados correctamente. |
| M16.6 | Operations: formularios y listados campañas e intervenciones; CRUD; selección zonas; estados | Test E2E: crear campaña, editar intervención, listar con filtros | 1) CRUD completo desde UI. 2) Estados y filtros funcionan. |
| M16.7 | Reporting: formulario solicitud, polling estado job, descarga cuando listo | Test E2E: solicitar reporte, esperar estado completed, descargar (o ver URL) | 1) Flujo completo. 2) Descarga o URL firmada operativa. |
| M16.8 | Estado global (Zustand/Redux) y TanStack Query; componentes reutilizables (Tailwind + Radix/Shadcn) | Revisión y tests de componentes | 1) Cache y estado coherentes. 2) Componentes reutilizables documentados o evidentes. |
| M16.9 | Tests E2E: login, mapa, una operación CRUD, solicitud reporte; accesibilidad básica | Suite E2E en CI; opcional lint a11y | 1) E2E pasan en pipeline. 2) Criterios a11y documentados o automatizados. |
| M16.10 | Docker para build y despliegue | Test: docker build exitoso; opcional smoke en entorno desplegado | 1) Dockerfile o instrucciones. 2) Build sin error. |

---

## Criterio global de “módulo completado”

Un **módulo** se considera **completado** cuando:

1. **Todos** sus entregables listados arriba están **completos** (cumplen sus criterios de verificación).
2. **Todos** los tests asociados a esos entregables **pasan** en CI.
3. La **documentación** del módulo en `docs/modulos/Mxx-*.md` está actualizada si hubo cambios de diseño.
4. El módulo está **desplegable** en un entorno de integración y los **dependientes** pueden integrarse (contrato estable y accesible).

Para módulos sin código (M0), “completado” significa que los entregables de documentación y proceso están publicados y referenciados.
