# M01 — Checklist de entregables

Referencia: [M01-entregables.md](M01-entregables.md).

## Estado por entregable

| ID | Entregable | Estado | Notas |
|----|------------|--------|--------|
| **M1.1** | Repo + estructura Express/TS + tests | OK | Estructura, Jest, tests unit e integración auth/map/rankings. |
| **M1.2** | Middleware auth JWT/JWKS + ABAC | OK | JWKS, test-token para tests, ABAC en servicios. Falta test integración ABAC con BD mock (regions_allowed → solo R1). |
| **M1.3** | Rutas /v1/map | OK | bbox, window, GeoJSON, ABAC, OpenAPI, tests. |
| **M1.4** | Rutas /v1/rankings | OK | region, limit, type, OpenAPI, tests. |
| **M1.5** | Redis cache mapa y rankings | OK | redis.ts, TTL en env, cache en mapService y rankingsService, test cache hit. README documenta rutas cacheadas y TTL. |
| **M1.6** | Rutas /v1/ops CRUD + SQS | OK | Migraciones, CRUD, jobPublisher con envelope, test unit SQS. Faltan tests integración: POST campaign 201, GET list, tenant isolation, body 400. |
| **M1.7** | Rutas /v1/reporting | OK | POST 202 + report_id, GET list, GET download (409 si pending). Faltan tests integración: POST 202, GET list, GET download con report completed/pending. |
| **M1.8** | OpenAPI actualizado | OK | docs/openapi.yaml con todos los paths y security. Script `validate:openapi`. CI `.github/workflows/api-ci.yml` ejecuta validación. Swagger UI en /docs (opcional). |
| **M1.9** | Docker Compose local | OK | Dockerfile (multi-stage), docker-compose.yml (postgres+PostGIS, redis, api), README con pasos y curl. |

## Gaps opcionales (mejoras)

1. **M1.2** — Test integración ABAC explícito: usuario con `regions_allowed` restringido → solo datos de esas regiones (con mock BD).

2. **M1.6 / M1.7** — Tests integración: ops (POST campaign 201, GET list, tenant isolation, body 400) y reporting (POST 202, GET list, GET download completed/pending); requieren BD de test o mocks.

3. **M1.8** — Servir Swagger UI en `GET /docs` (opcional).
