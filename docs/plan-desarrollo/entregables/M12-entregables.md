# M12. Operations Module — Entregables (descripción extensa)

El módulo de operaciones gestiona **campañas**, **intervenciones** y **asignaciones**. Expone CRUD vía API (M1), aplica ABAC y al crear/actualizar publica eventos a SQS para recálculos y para reporting/notary (M13, M14). Incluye campos para enlace ONDA/MRV.

Referencia: [../../modulos/M12-operations-module.md](../../modulos/M12-operations-module.md).

---

## M12.1 — Modelo de datos: campañas, intervenciones, asignaciones; migraciones

### Descripción

El **modelo de datos** debe incluir: **campañas** (id, tenant_id, objectives, zones [geometría o lista h3_id], start_date, end_date, status, created_at, updated_at); **intervenciones** (id, campaign_id, type, provider, budget, h3_ids o zone, status, evidence_refs, created_at, updated_at); **asignaciones** (id, intervention_id, assignee_id o team_id, role, status, created_at). Relaciones e integridad referencial (FK campaign_id en intervenciones, etc.) y **estados** (draft, active, closed, cancelled) documentados. Las **migraciones** crean las tablas e índices (tenant_id, campaign_id, status) para consultas y filtros.

### Qué desarrollar

- Definir esquema SQL o ORM: tablas campaigns, interventions, assignments con columnas anteriores (ajustar a diseño real). Añadir columnas para ONDA/MRV (onda_id, mrv_report_id nullable) en interventions o en tabla aparte.
- Crear migraciones (en el repo API o en repo compartido) que ejecuten CREATE TABLE en orden (campaigns → interventions → assignments); índices en tenant_id, campaign_id, status, dates. Down migrations para rollback si la herramienta lo soporta.
- Documentar en M12 el significado de cada estado y las transiciones permitidas (draft→active→closed).

### Tests

- Aplicar migraciones en BD de test; verificar que las tablas existen y que INSERT con FK correctas funciona; INSERT con campaign_id inexistente debe fallar (integridad referencial). Opcional: tests de integridad con ORM si se usa.
- Test de CRUD a nivel de repositorio: crear campaña, crear intervención vinculada, listar intervenciones por campaign_id; actualizar estado; eliminar o soft-delete según diseño.

### Criterios de verificación (entregable completo)

1. Las migraciones se aplican sin error y crean las tablas con FKs e índices.
2. Las relaciones y estados están documentados; los tests de CRUD e integridad pasan.

---

## M12.2 — Endpoints API CRUD campañas, intervenciones, asignaciones; ABAC

### Descripción

La API debe exponer **CRUD** completo para campañas, intervenciones y asignaciones (POST, GET list, GET by id, PATCH, opcional DELETE), con **autenticación** JWT y **ABAC**: el usuario solo ve y edita recursos de su **tenant_id** y dentro de sus **regions_allowed**. Los listados deben filtrar por tenant_id y opcionalmente por región, estado y fechas.

### Qué desarrollar

- Implementar en M1 (o en servicio ops) rutas: POST/GET/PATCH /v1/ops/campaigns, /v1/ops/interventions, /v1/ops/assignments; GET /v1/ops/campaigns/:id, etc. Validar body con esquema (tipos, requeridos); extraer tenant_id y regions_allowed del JWT (req.user). En cada query (list y get by id): WHERE tenant_id = $1 (y opcionalmente filtrar zones por regions_allowed si las zonas son regiones). En POST/PATCH: asignar siempre tenant_id del usuario; rechazar si zones incluyen regiones no permitidas.
- Respuestas: 201 para creación con body del recurso creado; 200 para get/update; 404 si el id no existe o pertenece a otro tenant. 403 si el usuario intenta acceder a recurso de otro tenant.
- Documentar en OpenAPI los endpoints y el uso de ABAC (solo datos del tenant y regiones permitidas).

### Tests

- **Integración**: crear campaña con JWT de tenant A → 201; GET list con mismo JWT → solo campañas de tenant A. Crear campaña con JWT de tenant B; GET list con JWT de tenant A → no incluye la campaña de B. GET /campaigns/:id de un id de tenant B con JWT de A → 404 o 403.
- Crear intervención vinculada a campaña de A; PATCH para cambiar estado; GET by id devuelve el recurso actualizado. Listar intervenciones con filter by campaign_id y by status.
- Tests con mocks de JWT (claims con tenant_id y regions_allowed) y BD con datos de dos tenants; asserts de que las respuestas están filtradas correctamente.

### Criterios de verificación (entregable completo)

1. Todos los endpoints CRUD están implementados y documentados; las operaciones requieren JWT y respetan tenant.
2. Los tests verifican que un usuario solo ve y modifica recursos de su tenant (y regiones permitidas).

---

## M12.3 — Publicación evento intervention_created/updated a SQS; al cerrar campaña disparar reporting y notary

### Descripción

Tras **crear** o **actualizar** una intervención (o campaña según diseño), el servicio debe **publicar un mensaje** a SQS con tipo **intervention_created** o **intervention_updated** y payload (intervention_id, campaign_id, h3_ids, type, status, tenant_id) para que M7/M9 reaccionen (recálculo de celdas afectadas). Al **cerrar** una campaña (status → closed), debe disparar un **job de reporting** (M13) y opcionalmente **notary** (M14): publicar a report-jobs y/o notary-jobs con referencia a la campaña cerrada.

### Qué desarrollar

- En el servicio de ops (o en los handlers de POST/PATCH): después de persistir en BD, construir payload del evento (intervention_id, campaign_id, h3_ids, type, status, tenant_id, timestamp). Publicar a la cola configurada (ej. ingest-intervention o ops-events) con body según contrato M4 (intervention_created o intervention_updated). Usar cliente SQS (AWS SDK o equivalente) con permisos IAM adecuados.
- Al actualizar campaña a status = "closed": además del evento de intervención si aplica, publicar mensaje a report-jobs (tipo "campaign_closed", campaign_id, params para reporte before/after) y a notary-jobs (tipo "campaign_closed", campaign_id, evidence_ref) según diseño. Documentar el flujo en M12 y en M13/M14.
- Manejar errores de publicación (retry, log); si la publicación falla, el recurso ya está persistido; considerar tabla de "eventos pendientes" o reintento asíncrono según criticidad.

### Tests

- **Integración**: crear intervención vía API (POST /v1/ops/interventions); comprobar que se ha enviado un mensaje a SQS (mock de SQS o cola de test) con body que contiene intervention_id, campaign_id, type, status. Actualizar intervención (PATCH) → otro mensaje con intervention_updated. Cerrar campaña (PATCH campaign status to closed) → comprobar que se publicó al menos un mensaje a report-jobs (o notary-jobs) con referencia a la campaña (mock o assertion del payload).
- Tests con mock del publicador SQS: verificar que se llama con el payload correcto en cada operación (create, update, close campaign).

### Criterios de verificación (entregable completo)

1. Los eventos intervention_created e intervention_updated se publican con payload correcto al crear/actualizar intervenciones.
2. Al cerrar una campaña se disparan los jobs de reporting y notary según el diseño (y está documentado).

---

## M12.4 — Campos/tablas para enlace ONDA/MRV

### Descripción

Para la trazabilidad con **ONDA** y **MRV** (Medición, Reporte, Verificación), las intervenciones (o campañas) deben tener **campos** o una **tabla** que almacene identificadores externos: onda_id, mrv_report_id, evidence_hash, etc. Así M14 puede persistir las referencias cuando se notarice y la API puede exponerlas para que la UI o los reportes muestren el enlace a la evidencia externa.

### Qué desarrollar

- Añadir a la tabla **interventions** (o a una tabla **intervention_evidence**) columnas: onda_id (VARCHAR nullable), mrv_report_id (VARCHAR nullable), evidence_hash (VARCHAR nullable), notarized_at (TIMESTAMPTZ nullable). Si se usa tabla separada: intervention_id, onda_id, tx_hash, evidence_hash, created_at. Migración que añada las columnas.
- Documentar en M12 que estos campos son poblados por M14 (Notary Connector) y que la API puede exponerlos en GET /interventions/:id (solo lectura para el cliente). No exponer datos sensibles; solo identificadores para verificación.
- Opcional: endpoint o campo en respuesta que incluya URL de verificación ONDA si existe.

### Tests

- **Revisión**: el esquema incluye las columnas (o la tabla) documentadas; un test que actualice intervention con onda_id y luego GET por id devuelve ese valor (o que M14 pueda actualizar la fila tras notarización). Test de integración M14 puede incluir la actualización de intervention con onda_id después de notarizar.

### Criterios de verificación (entregable completo)

1. Los campos o la tabla para ONDA/MRV están creados y documentados.
2. M14 (o un test) puede persistir onda_id/tx_hash/evidence_hash y la API puede devolverlos en la respuesta del recurso.

---

## M12.5 — Tests integración API + BD + SQS

### Descripción

El módulo de operaciones debe tener una **suite de tests de integración** que cubra los flujos principales: creación de campaña e intervención, actualización de estados, listados con filtros, publicación a SQS en create/update y en cierre de campaña. Los tests deben usar BD real o contenedor y mock de SQS (o cola de test) y ejecutarse en CI sin flakiness.

### Qué desarrollar

- Tests que combinen API (requests HTTP a los endpoints), BD (comprobar que los datos persistidos son correctos) y verificación de mensajes SQS (que se publicó el mensaje esperado). Usar base de datos de test (contenedor Postgres o BD efímera) y limpiar datos entre tests o usar transacciones que se revierten.
- Casos: 1) Crear campaña → 201, GET devuelve la campaña; crear intervención con campaign_id → 201; listar intervenciones por campaign_id → 200 con la intervención; comprobar 1 mensaje a SQS con intervention_created. 2) Cerrar campaña → PATCH status closed; comprobar mensaje a report-jobs (o notary). 3) Usuario tenant A no ve campaña de tenant B (crear con B, listar con A → vacío o sin esa id).
- Configurar CI para ejecutar la suite (con servicios de test o mocks); todos los tests pasan y no hay dependencia de orden.

### Tests

- La suite incluye al menos: creación campaña e intervención, listado y filtros, actualización de estado, cierre de campaña y verificación de publicación SQS en los puntos definidos.
- npm test o pytest ejecuta los tests de integración; el reporte muestra todos en verde; no hay tests que fallen de forma intermitente.

### Criterios de verificación (entregable completo)

1. Los flujos principales (CRUD, filtros, eventos SQS) están cubiertos por tests de integración.
2. La suite pasa en CI y no introduce regresiones al cambiar el código de ops.
