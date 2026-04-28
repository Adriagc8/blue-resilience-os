# M1. API Service — Entregables (descripción extensa)

El API Service expone los datos y acciones del Blue Resilience OS: mapa (capas H3), rankings, operaciones (campañas, intervenciones), reporting y descargas. Es **read-heavy**; las operaciones pesadas se delegan a workers vía SQS. Incluye validación JWT con JWKS (M2), ABAC, cache Redis y OpenAPI.

Referencia: [../../modulos/M01-api-service.md](../../modulos/M01-api-service.md).

---

## M1.1 — Repo blue-resilience-api con Express, TypeScript y estructura según M01

### Descripción

El servicio API debe vivir en el repositorio `blue-resilience-api` con stack Node.js LTS, Express y TypeScript, y una estructura de carpetas que separe rutas (`/v1/map`, `/v1/rankings`, `/v1/ops`, `/v1/reporting`), servicios de negocio, middleware (auth, rate limit, errores), cliente SQS y acceso a BD. Esto facilita tests unitarios con mocks y mantenimiento.

### Qué desarrollar

- Inicializar repo `blue-resilience-api` con `package.json`, `tsconfig.json`, Express y TypeScript.
- Crear estructura: `src/index.ts`, `src/app.ts`, `src/config/env.ts`, `src/middleware/` (auth, rateLimit, errorHandler), `src/routes/v1/` (map, rankings, ops, reporting), `src/services/` (mapService, rankingsService, opsService, reportingService), `src/queue/jobPublisher.ts`, `src/db/pool.ts`.
- Configurar scripts: `npm run dev`, `npm run build`, `npm test`. Configurar runner de tests (Jest, Vitest o Mocha) y carpetas `tests/unit/` y `tests/integration/`.
- README con descripción, requisitos (Node, Postgres, Redis, opcional M2) y enlace a doc del módulo.

### Tests

- **Tests unitarios** de servicios y rutas con mocks (BD, Redis, SQS, JWKS):
  - Servicio de mapa: con mock de Postgres que devuelve filas de celdas, el servicio devuelve estructura esperada (GeoJSON o lista); con mock que devuelve vacío, respuesta sin datos.
  - Servicio de rankings: mock de BD con scores; respuesta con top celdas/regiones.
  - Rutas: con middleware auth mockeado (claims inyectados), GET /v1/map y GET /v1/rankings devuelven 200 y estructura coherente con el mock.
- Criterio: `npm test` ejecuta la suite y todos los tests unitarios pasan.

### Criterios de verificación (entregable completo)

1. Repositorio inicializado con Express y TypeScript y estructura alineada con M01.
2. Tests unitarios de servicios y rutas (con mocks) pasan en CI.

---

## M1.2 — Middleware auth: validar JWT con JWKS (M2), extraer claims, ABAC

### Descripción

Todas las rutas que requieran autenticación deben pasar por un **middleware** que: 1) lea el header `Authorization: Bearer <token>`; 2) obtenga las claves públicas del Auth Service (JWKS) y verifique la firma del JWT; 3) extraiga los claims (sub, tenant_id, roles, regions_allowed, datasets_allowed) y los adjunte al contexto (req.user o similar); 4) si el token falta o es inválido, responda 401. Para rutas que devuelven datos geo o por tenant, el middleware o los servicios deben aplicar **ABAC**: filtrar resultados según regions_allowed y datasets_allowed del usuario.

### Qué desarrollar

- Implementar middleware `auth.ts`: obtener JWKS desde URL configurada (M2), cachear JWKS en memoria con TTL; para cada request con Bearer token, verificar firma y expiración, decodificar claims y asignar a `req.user` (o equivalente); si no hay token o verificación falla, responder 401 con mensaje estándar.
- Aplicar el middleware a las rutas protegidas (map, rankings, ops, reporting); rutas públicas (health, OpenAPI) sin middleware.
- En servicios que leen datos (mapService, rankingsService, opsService), recibir `user` del request y aplicar filtros: cláusulas WHERE por tenant_id y por regions_allowed (y datasets_allowed si aplica) para que un usuario solo vea datos de sus regiones/datasets permitidos.
- Documentar en código o en OpenAPI que las rutas requieren Bearer token y que los datos se filtran por ABAC.

### Tests

- **Integración**: request a GET /v1/map (o /v1/rankings) **sin** header Authorization → 401.
- Request con header `Authorization: Bearer <token_inválido>` (token mal formado o firmado con otra clave) → 401.
- Request con JWT válido (firmado con la clave que expone M2 o un mock de JWKS en test) que contiene tenant_id y regions_allowed = ["R1"] → 200; comprobar que la respuesta solo contiene datos de R1 (mock de BD que devuelve filas de varias regiones; el servicio debe filtrar y devolver solo R1).
- Test ABAC: usuario con regions_allowed vacío o que no incluye la región de los datos → respuesta vacía o 403 según diseño.

### Criterios de verificación (entregable completo)

1. Request sin token o con token inválido devuelve 401.
2. Request con JWT válido (verificado con JWKS) devuelve 200 y los claims están disponibles en el contexto.
3. Los datos devueltos están filtrados por regions_allowed (y tenant_id/datasets_allowed cuando aplique).

---

## M1.3 — Rutas /v1/map: capas por celda, bbox, resolución, ventana temporal; respuesta GeoJSON o tiles

### Descripción

Las rutas de **mapa** exponen datos geoespaciales por celda H3: capas de risk, impact, priority, coverage (y las que se definan en M6). El cliente puede filtrar por **bbox** (bounding box), **resolución** H3, **ventana temporal** (daily, weekly, monthly) y opcionalmente por capa. La respuesta debe ser GeoJSON (FeatureCollection de celdas con propiedades) o tiles vectoriales según el diseño; debe estar documentada en OpenAPI y respetar ABAC (solo regiones permitidas del usuario).

### Qué desarrollar

- Implementar endpoint(s) GET /v1/map (o /v1/map/cells, /v1/map/layers según diseño) con query params: bbox (minLon,minLat,maxLon,maxLat), resolution (opcional), window (daily|weekly|monthly), layer (opcional, para una sola capa).
- En mapService: construir query a PostGIS (tablas cells, cell_features_*, cell_scores_current según M6) con filtro por bbox (ST_MakeEnvelope o equivalente), ventana temporal y límite de resultados; aplicar filtro ABAC por regions_allowed del usuario (join con región o filtro por lista de regiones).
- Formatear respuesta como GeoJSON FeatureCollection (cada celda como Feature con geometry y properties con los valores de la capa) o como tiles; documentar el formato en OpenAPI (schema de respuesta).
- Manejar errores: bbox inválido → 400; sin datos → 200 con array vacío.

### Tests

- **Integración**: GET /v1/map con params válidos (bbox, window) y JWT válido → 200; body con estructura GeoJSON (type, features array); cada feature tiene geometry y properties.
- GET con bbox que no intersecta ninguna celda (o BD vacía) → 200 con features vacío.
- GET con usuario que tiene regions_allowed restringido → respuesta solo con celdas de esas regiones (verificar con mock de BD que tenga celdas de varias regiones).
- GET con params faltantes o bbox mal formado → 400 con mensaje de error.
- OpenAPI: el endpoint y los query params están documentados en openapi.yaml.

### Criterios de verificación (entregable completo)

1. Endpoint documentado en OpenAPI con query params y schema de respuesta.
2. Respuesta tiene la estructura acordada (GeoJSON o tiles) y los filtros (bbox, ventana) se aplican.
3. ABAC: los datos devueltos están limitados a las regiones permitidas del usuario.

---

## M1.4 — Rutas /v1/rankings: top celdas, top regiones, portafolios

### Descripción

Las rutas de **rankings** exponen listas ordenadas de celdas o regiones prioritarias y, si aplica, **portafolios** (conjuntos de celdas con tipo de intervención y presupuesto recomendado) generados por M10. Parámetros típicos: región, tenant, límite (top N), tipo (cells | regions | portfolio). Los datos se leen de tablas o vistas que el worker M10 actualiza; la API solo lee y aplica ABAC.

### Qué desarrollar

- Implementar GET /v1/rankings (o /v1/rankings/cells, /v1/rankings/regions, /v1/rankings/portfolio) con query params: region (opcional), limit (default 10 o 100), type (opcional).
- rankingsService: consultar PostGIS (tablas de rankings y portfolio_plans según M10); filtrar por tenant_id y regions_allowed del usuario; ordenar y limitar; devolver JSON con lista de ítems (h3_id, score, region, etc.) o estructura de portafolio (celdas + tipo intervención + presupuesto).
- Documentar en OpenAPI el contrato de request/response.

### Tests

- GET /v1/rankings con JWT válido → 200; body con array de rankings (celdas o regiones) con campos esperados.
- GET con filtro region=X → solo ítems de la región X (mock de BD).
- Usuario con regions_allowed limitado → solo rankings de esas regiones.
- Listado vacío cuando no hay datos → 200 con array vacío.

### Criterios de verificación (entregable completo)

1. Endpoints de rankings operativos y documentados.
2. Datos filtrados por tenant y región según ABAC; formato de respuesta estable.

---

## M1.5 — Redis: cache de respuestas mapa y rankings; TTL configurable

### Descripción

Para reducir carga en PostGIS y mejorar latencia, las respuestas de **mapa** y **rankings** deben cachearse en **Redis**. La clave de cache debe incluir los parámetros de la petición (bbox, window, layer, tenant_id o user_id si se cachea por usuario) y opcionalmente un hash del JWT o solo tenant_id para no mezclar datos de usuarios. TTL configurable por variable de entorno (ej. 60 segundos para mapa, 300 para rankings).

### Qué desarrollar

- Integrar cliente Redis (ioredis o node-redis); configurar REDIS_URL y TTL_MAP_CACHE, TTL_RANKINGS_CACHE (o un único TTL) en env.
- En mapService y rankingsService (o en un middleware de cache): antes de consultar PostGIS, construir clave (por ejemplo `map:v1:${bbox}:${window}:${tenantId}`); GET en Redis; si hay valor, devolverlo (deserializar JSON). Si no, ejecutar query, serializar respuesta, SET en Redis con TTL, devolver respuesta.
- Documentar en README o config las variables de cache y el comportamiento (qué rutas se cachean, TTL).

### Tests

- **Integración**: primera petición GET /v1/map con params P → 200 y respuesta R; verificar que se escribió en Redis (clave esperada). Segunda petición idéntica → 200 con misma respuesta R sin necesidad de llamar a Postgres (puede verificarse con mock de pool que cuenta llamadas: la segunda no debe incrementar si la respuesta viene de cache). Opcional: métrica o log de cache hit.
- Tras expirar TTL (o borrar clave), la siguiente petición debe volver a llamar a Postgres y rellenar cache.

### Criterios de verificación (entregable completo)

1. Redis está configurado y las rutas de mapa y rankings usan cache.
2. Un test o verificación manual confirma que una segunda petición idéntica no realiza query a BD (o que hay cache hit).

---

## M1.6 — Rutas /v1/ops: CRUD campañas, intervenciones, asignaciones

### Descripción

Las rutas **ops** permiten crear, leer, actualizar y listar **campañas**, **intervenciones** y **asignaciones** (M12). Cada operación de escritura (crear, actualizar) debe persistir en Postgres y, según diseño, **publicar un evento** a SQS (intervention_created, intervention_updated) para que workers recalculen o actualicen evidencia. ABAC: usuario solo ve y edita recursos de su tenant y regiones permitidas.

### Qué desarrollar

- Endpoints REST para campañas: POST /v1/ops/campaigns, GET /v1/ops/campaigns, GET /v1/ops/campaigns/:id, PATCH /v1/ops/campaigns/:id, (DELETE si aplica). Cuerpo con objetivos, zonas (geometría o lista de h3_id), fechas, estado.
- Endpoints para intervenciones: POST /v1/ops/interventions, GET /v1/ops/interventions, GET /v1/ops/interventions/:id, PATCH /v1/ops/interventions/:id. Cuerpo con tipo, proveedor, presupuesto, campaña_id, celdas, estado.
- Endpoints para asignaciones: CRUD análogo; relación con intervenciones y responsables.
- opsService: validar datos, persistir en Postgres (tablas de M12), aplicar tenant_id del usuario; tras insert/update, invocar jobPublisher para enviar mensaje a cola SQS con tipo intervention_created o intervention_updated y payload (id, tipo, celdas afectadas, etc.).
- Filtrar todos los listados y lecturas por tenant_id y por regions_allowed.

### Tests

- **Integración**: POST /v1/ops/campaigns con JWT y body válido → 201 y body con id de campaña; GET /v1/ops/campaigns devuelve esa campaña; PATCH para actualizar estado → 200. Comprobar que se publicó un mensaje a SQS (mock de SQS o cola de test con assertion de mensaje).
- Crear intervención asociada a campaña → 201; listar intervenciones filtradas por campaña → 200 con la nueva.
- Usuario de tenant A no ve campañas de tenant B (mock de BD con datos de dos tenants; solo se devuelven las de A).
- Validación: body inválido (campos requeridos faltantes) → 400.

### Criterios de verificación (entregable completo)

1. CRUD completo para campañas, intervenciones y asignaciones operativo.
2. Tras crear o actualizar intervención (o campaña según diseño), se publica evento a SQS con payload correcto (mock o integración verificable).

---

## M1.7 — Rutas /v1/reporting: solicitar generación, listar, URL firmada descarga

### Descripción

El flujo de **reporting** es asíncrono: el cliente **solicita** la generación (POST con tipo y parámetros), la API crea un **job** en SQS (report-jobs) y devuelve un **report_id**; el cliente **lista** reportes (GET) y consulta el **estado**; cuando el estado es completed, la API ofrece **descarga** mediante **URL firmada** a S3 (evidence o exports). La API no genera el reporte; solo orquesta el job y sirve metadatos y URL.

### Qué desarrollar

- POST /v1/reporting: body con type (nacional, before_after, trazabilidad, etc.), params (región, campaña_id, fechas). Validar, crear registro en BD con estado "pending", publicar mensaje a SQS report-jobs con report_id y params, devolver 202 Accepted con { report_id }.
- GET /v1/reporting: listar reportes del tenant con filtros opcionales; respuesta con report_id, type, status, created_at, completed_at (si aplica).
- GET /v1/reporting/:id o GET /v1/reporting/:id/download: si status es completed, generar URL firmada (S3 getSignedUrl o equivalente) con expiración corta (ej. 15 min) y devolverla en el body o como redirect; si status es pending o failed, 200 con status o 404/409 según diseño.
- reportingService: interacción con BD (tabla reports con report_id, tenant_id, type, status, s3_path, etc.) y con S3 (generación de URL firmada); jobPublisher para SQS.

### Tests

- POST /v1/reporting con body válido → 202 y body con report_id; comprobar que se insertó fila en BD con status pending y que se envió mensaje a SQS (mock).
- GET /v1/reporting → 200 con lista que incluye el report_id anterior; filtro por tenant: solo reportes del usuario.
- Simular report completado (actualizar en BD status=completed y s3_path); GET /v1/reporting/:id/download → 200 con URL firmada en body (o redirect); la URL debe ser válida (formato y expiración en el futuro).
- GET download para report con status pending → 409 o 404 según diseño.

### Criterios de verificación (entregable completo)

1. POST crea el job (registro en BD + mensaje a SQS) y devuelve report_id.
2. GET list devuelve los reportes del tenant con estado.
3. GET descarga para report completed devuelve una URL firmada válida (y opcionalmente la URL es accesible en test con S3 local o mock).

---

## M1.8 — OpenAPI (Swagger) actualizado

### Descripción

La API debe estar documentada con **OpenAPI 3.x** (archivo YAML o JSON) para que frontend, pruebas y herramientas puedan conocer el contrato. Debe incluir todos los endpoints /v1 (map, rankings, ops, reporting), parámetros, schemas de request/response, y seguridad (Bearer JWT). La CI puede validar que el archivo es válido y opcionalmente que los endpoints implementados coinciden con el spec (contract tests).

### Qué desarrollar

- Mantener archivo docs/openapi.yaml (o openapi.json) con: info, servers, paths para cada ruta /v1/map, /v1/rankings, /v1/ops/*, /v1/reporting/*; components/schemas para los cuerpos y respuestas; securitySchemes Bearer JWT y aplicación a las rutas protegidas.
- Asegurar que los query params, body y respuestas documentados coinciden con la implementación actual.
- Opcional: servir Swagger UI en GET /docs o /api-docs usando el mismo archivo; o generar cliente TypeScript desde OpenAPI para la UI (M16).

### Tests

- **CI**: validar que openapi.yaml es un OpenAPI 3 válido (herramienta como spectral o swagger-cli validate).
- Opcional: tests de contrato que envíen requests a la API y comprueben que la respuesta cumple el schema de la respuesta definido en OpenAPI.

### Criterios de verificación (entregable completo)

1. openapi.yaml (o equivalente) existe y está actualizado con todos los endpoints /v1.
2. El archivo pasa una validación de OpenAPI 3 en CI; los endpoints documentados reflejan la implementación.

---

## M1.9 — Docker Compose local: API + Postgres + PostGIS + Redis

### Descripción

Para desarrollo e integración, debe poder levantarse un stack local con la **API**, **Postgres** (con PostGIS), **Redis** y opcionalmente el **Auth (M2)** para probar con JWT real. Docker Compose debe definir los servicios, variables de entorno y volúmenes; el README debe explicar cómo ejecutar migraciones (de API y de M6 si están en el mismo repo o accesibles) y cómo hacer una petición de prueba.

### Qué desarrollar

- docker-compose.yml con servicios: postgres (imagen con PostGIS), redis, api (build del Dockerfile del repo API con DATABASE_URL, REDIS_URL, JWKS_URI apuntando a Auth si está en el compose). Opcional: servicio auth (M2) para tener flujo completo.
- Variables de entorno documentadas en .env.example (DATABASE_URL, REDIS_URL, JWKS_URI, SQS_QUEUE_URLS si se usan mocks locales, etc.).
- README: pasos para `docker-compose up -d`, ejecutar migraciones (npm run migrate o script), y ejemplo de curl a GET /v1/map con un token de prueba o a health.

### Tests

- **Integración**: levantar el stack (docker-compose up), esperar a que la API esté lista (healthcheck), ejecutar migraciones si es necesario; enviar GET /health o GET /v1/map con un token válido (generado contra Auth en el compose o token de test) y comprobar 200. Opcional: test automatizado que levante el stack, espere y haga la petición.
- Criterio: al menos un flujo (health o map/rankings) responde correctamente contra el stack local.

### Criterios de verificación (entregable completo)

1. El stack (API + Postgres + PostGIS + Redis) levanta correctamente con docker-compose.
2. Al menos un flujo de lectura (map o rankings) responde 200 contra ese stack; documentación permite a un desarrollador reproducirlo.
