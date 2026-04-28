# M1. API Service

## Resumen

Servicio REST que expone los datos y acciones del Blue Resilience OS: mapa, celdas, scores, campañas, intervenciones, reportes y descargas de evidencia. Es **read-heavy** y debe responder con baja latencia; las operaciones pesadas (recalcular, simular, generar reportes) se delegan publicando jobs a SQS.

## Alcance

- **Endpoints** para:
  - **Map view**: capas por celda (risk, impact, priority, coverage); time slider (daily/weekly/monthly).
  - **Rankings**: top celdas, top regiones, portafolios con presupuesto.
  - **Ops**: crear y gestionar campañas, intervenciones, asignaciones y estados.
  - **Reporting**: solicitar generación de reportes, listar reportes, descargar evidence packs.
- **Seguridad**: validación JWT y enforcement de permisos (ABAC: atributos del usuario y recurso).
- **No incluye**: ejecución de cálculos pesados (recalculos, simulaciones, generación de reportes); eso se hace en workers vía SQS.

## Organización del proyecto

Repositorio recomendado: `blue-resilience-api`.

```
blue-resilience-api/
├── src/
│   ├── index.ts              # Entrada Express
│   ├── app.ts                # Configuración Express, middleware
│   ├── config/
│   │   └── env.ts
│   ├── middleware/
│   │   ├── auth.ts           # JWT + ABAC
│   │   ├── rateLimit.ts
│   │   └── errorHandler.ts
│   ├── routes/
│   │   ├── v1/
│   │   │   ├── map.ts        # Capas, time slider
│   │   │   ├── rankings.ts
│   │   │   ├── ops.ts        # Campañas, intervenciones
│   │   │   └── reporting.ts
│   │   └── index.ts
│   ├── services/
│   │   ├── mapService.ts     # Lecturas PostGIS, cache
│   │   ├── rankingsService.ts
│   │   ├── opsService.ts
│   │   └── reportingService.ts
│   ├── queue/                # Cliente SQS para publicar jobs
│   │   └── jobPublisher.ts
│   └── db/
│       └── pool.ts           # Pool PostgreSQL (solo lecturas)
├── tests/
│   ├── unit/
│   └── integration/
├── docs/
│   └── openapi.yaml          # OpenAPI 3.x / Swagger
├── package.json
├── tsconfig.json
└── Dockerfile
```

- **Versionado**: todos los endpoints bajo `/v1/...` (o `/v2/...` cuando haya breaking changes).
- **Contratos**: tipos TS pueden generarse desde M4 (schemas) o definirse en el repo y alinearse con M4.

## Stack técnico

- **Runtime**: Node.js LTS.
- **Framework**: Express + TypeScript.
- **Base de datos**: PostgreSQL + PostGIS (principalmente lecturas).
- **Cache**: Redis (queries de mapas y rankings, rate limiting).
- **Documentación**: OpenAPI (Swagger).
- **Logging**: pino o winston; métricas a nivel de aplicación (latencia por ruta, códigos de estado).

## Componentes

| Componente | Responsabilidad |
|------------|-----------------|
| **Rutas /v1/map** | Capas por celda (risk, impact, priority, coverage); parámetros de tiempo (daily/weekly/monthly); respuestas GeoJSON o tiles si se usan. |
| **Rutas /v1/rankings** | Top celdas, top regiones, portafolios con restricciones de presupuesto. |
| **Rutas /v1/ops** | CRUD campañas, intervenciones, asignaciones; transiciones de estado. |
| **Rutas /v1/reporting** | Solicitar generación (publica job SQS), listar reportes, devolver URL firmada o stream para evidence pack. |
| **Middleware auth** | Validar JWT con JWKS (M2), extraer claims (tenant_id, roles, scopes, regions_allowed, datasets_allowed) y aplicar ABAC. |
| **Cache Redis** | Cachear respuestas de map y rankings por clave (bbox, resolución, ventana temporal); TTL configurable. |
| **Job publisher** | Publicar mensajes a colas SQS (reports, prioritization, etc.) sin esperar el resultado. |

## Desarrollo

### Levantar entorno local

- PostgreSQL + PostGIS y Redis (Docker Compose recomendado).
- Variables de entorno: `DATABASE_URL`, `REDIS_URL`, `JWKS_URI` (M2), `SQS_QUEUE_URLS`, etc.
- `npm install` y `npm run dev` (ts-node o nodemon).

### Flujo de trabajo

- **Lecturas**: el servicio consulta PostGIS (y Redis si hay cache); evitar queries sin índices y sin límites.
- **Escrituras operacionales**: campañas/intervenciones se persisten en Postgres desde la API; si un cambio debe disparar recálculos, la API publica un mensaje a SQS después de guardar.
- **Reportes y trabajos pesados**: la API solo crea el job en SQS y devuelve un `job_id` o similar; el cliente consulta el estado o la descarga cuando esté listo (polling o webhook según diseño).

### Puntos de extensión

- Añadir nueva capa al mapa: nuevo endpoint o parámetro en `/v1/map`, uso de tablas/views en PostGIS ya existentes o nuevas (coordinar con M6).
- Añadir nuevo tipo de reporte: nuevo tipo de job en SQS y ruta en `/v1/reporting`.

## Inputs y outputs

- **Input**: JWT en header (Bearer); parámetros geo/temporales (bbox, resolución, ventana); body en operaciones (crear campaña, intervención, solicitar reporte).
- **Output**: JSON (y GeoJSON/tiles cuando aplique); para descargas, URLs firmadas a S3 (evidence/exports) o stream desde storage.

Los formatos de request/response deben estar documentados en OpenAPI y alineados con los contratos de M4 cuando haya payloads compartidos (p. ej. definición de intervención).

## Consideraciones

- **Rendimiento**: evitar queries PostGIS muy grandes sin índices; usar límites y paginación; cachear mapas y rankings en Redis.
- **Seguridad**: JWT validado con JWKS; ABAC para filtrar datos por tenant y regiones/datasets permitidos.
- **Versionado**: mantener `/v1/` y no romper compatibilidad en la misma versión; para cambios breaking, exponer `/v2/`.
- **Observabilidad**: logs estructurados y métricas (latencia, errores, uso de cache) para M15.

## Referencias cruzadas

- [M2. Auth Service](M02-auth-service.md): emisión de JWT y JWKS para validación.
- [M4. Data Contracts & Schemas](M04-data-contracts-schemas.md): contratos de payloads si se comparten con eventos/workers.
- [M6. Geospatial Core](M06-geospatial-core.md): tablas y vistas que la API lee para mapa y rankings.
- [M12. Operations Module](M12-operations-module.md): lógica de campañas e intervenciones (puede vivir en este repo o en uno compartido).
- [M13. Reporting & Evidence Packs](M13-reporting-evidence-packs.md): jobs de generación de reportes y evidence.
- [M15. Observability & Audit](M15-observability-audit.md): logs y métricas.
