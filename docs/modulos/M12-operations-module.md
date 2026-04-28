# M12. Operations Module (Campañas e intervenciones)

## Resumen

Módulo de **gestión operativa** de lo que se ejecuta en el terreno: campañas, intervenciones, asignaciones y seguimiento. Incluye CRUD de campañas (objetivos, zonas, fechas), intervenciones (tipo, proveedor, presupuesto, estado), asignaciones y enlace con evidencia ONDA/MRV. Los cambios en operaciones generan eventos que disparan recálculos de celdas afectadas y reporting.

## Alcance

- **CRUD**: campañas (objetivos, zonas, fechas); intervenciones (tipo, proveedor, presupuesto, estado); asignaciones y seguimiento.
- **Enlace** con evidencia ONDA y MRV (Medición, Reporte, Verificación) para trazabilidad y financiamiento.
- Integración con el resto del sistema: cambios en operaciones → eventos → recálculo de celdas afectadas (M9, M10) y disparo de reporting/evidence (M13, M14).
- La API (M1) expone los endpoints operacionales; puede compartir repo con M1 o ser un servicio separado que use la misma base Postgres.

## Organización del proyecto

Puede vivir en el mismo repo que la API (M1) como rutas y servicios de “ops”, o en un repo `blue-resilience-ops`.

```
blue-resilience-api/   (o blue-resilience-ops)
├── src/
│   ├── routes/
│   │   └── v1/
│   │       ├── campaigns.ts
│   │       ├── interventions.ts
│   │       └── assignments.ts
│   ├── services/
│   │   ├── campaignService.ts
│   │   ├── interventionService.ts
│   │   └── assignmentService.ts
│   ├── db/
│   │   └── migrations/
│   │       ├── campaigns.sql
│   │       ├── interventions.sql
│   │       └── assignments.sql
│   └── queue/
│       └── opsEvents.ts    # Publicar intervention_created/updated, etc. a SQS
└── ...
```

Al crear o actualizar una campaña o intervención, el servicio publica mensajes a SQS (para M3/M7 o para colas de recálculo/reporting) de modo que el resto del pipeline reaccione sin acoplar la API a los workers.

## Stack técnico

- **API**: Node.js + Express + TypeScript (operacional), mismo stack que M1.
- **Base de datos**: PostgreSQL (tablas de campañas, intervenciones, asignaciones); puede ser el mismo RDS que usa la API para lectura de mapa/rankings.
- **Colas**: SQS para disparar recálculos (prioritization, impact) y jobs de reporting cuando cambie el estado (p. ej. cierre de campaña).

## Componentes

| Componente | Responsabilidad |
|------------|-----------------|
| **Campañas** | Entidad con objetivos, zonas (geometría o lista de celdas H3), fechas inicio/fin, estado; CRUD y transiciones de estado (borrador, activa, cerrada). |
| **Intervenciones** | Entidad con tipo, proveedor, presupuesto, estado, vinculación a campaña y celdas; CRUD; eventos intervention_created/updated para M3. |
| **Asignaciones** | Asignación de recursos o equipos a intervenciones; seguimiento (avance, evidencias). |
| **Event publisher** | Tras crear/actualizar campaña o intervención, publicar evento a SQS para que ETL o workers de recálculo actualicen features/scores y para que M13/M14 generen reportes o notarización. |
| **Enlace ONDA/MRV** | Campos o entidades que referencian evidencia externa (onda_id, MRV_report_id); integración explícita en M14. |

## Desarrollo

### Flujo de trabajo

1. Usuario crea o edita campaña/intervención vía API (M1); el servicio valida, persiste en Postgres y aplica ABAC (tenant, regiones permitidas).
2. Tras persistir, se publica evento (intervention_created o intervention_updated) a SQS con payload que incluya celdas afectadas, tipo, estado.
3. Workers downstream (M7, M9, M10) consumen estos eventos o son disparados por cola de “recalc” para actualizar cell_features y cell_scores en las celdas afectadas.
4. Al cerrar una campaña o marcar intervención como verificada, se puede disparar job de reporting (M13) y notarización (M14).

### Puntos de extensión

- Workflow de aprobación: estados intermedios (pendiente aprobación, aprobada, rechazada) y notificaciones.
- Integración MRV: endpoints o jobs que sincronizan con sistemas MRV externos y actualizan estado o evidencias.

## Inputs y outputs

- **Input**: requests HTTP (crear/actualizar campaña, intervención, asignación) con JWT; body con objetivos, zonas, fechas, tipo, proveedor, presupuesto, etc.
- **Output**: respuestas CRUD (JSON); mensajes publicados a SQS para eventos que disparan recálculos y reporting; datos leídos por la API para listados y detalle (mapa de operaciones).

## Consideraciones

- **Consistencia**: las zonas (celdas H3) de campañas e intervenciones deben usar la misma resolución que M6 para que los recálculos sean coherentes.
- **Auditoría**: registrar quién creó/modificó y cuándo; enlace con ONDA/MRV para evidencia verificable (M14).
- **Permisos**: ABAC para que cada tenant solo vea y edite sus campañas e intervenciones dentro de sus regiones permitidas.

## Referencias cruzadas

- [M1. API Service](M01-api-service.md): expone endpoints de ops; puede ser el mismo servicio.
- [M3. Event Ingestion Gateway](M03-event-ingestion-gateway.md): eventos intervention_created/updated pueden pasar por M3 o publicarse desde M12 directamente a SQS.
- [M9. Impact Engine](M09-impact-engine.md): recálculo de scores en celdas afectadas por intervenciones.
- [M10. Prioritization & Portfolio Builder](M10-prioritization-portfolio.md): portfolios pueden materializarse en campañas/intervenciones.
- [M13. Reporting & Evidence Packs](M13-reporting-evidence-packs.md): reportes por campaña e intervención.
- [M14. ONDA / Notary Connector](M14-onda-notary-connector.md): notarización al cerrar campaña o emitir evidence pack.
