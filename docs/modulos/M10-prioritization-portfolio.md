# M10. Prioritization & Portfolio Builder

## Resumen

Módulo que responde **“¿dónde actuar primero?”** y arma **portafolios** con restricciones (presupuesto, región, tipo de intervención). Incluye ranking simple (v1) por scoring ponderado y portfolio (v2) con optimización bajo constraints; se dispara por schedule, por cambios en features o por petición desde la API.

## Alcance

- **Ranking (v1)**: scoring ponderado sobre scores por celda (riesgo, impacto, prioridad, cobertura); salida: lista ordenada de celdas.
- **Portfolio (v2)**: optimización con constraints (presupuesto, región, tipo de intervención); salida: lista de celdas + tipo de intervención + presupuesto recomendado.
- **Triggers**: ejecución diaria por schedule; por cambios en features/scores; o por request API (usuario pide un plan).
- Persistencia de resultados en PostGIS/RDS para que la API sirva rankings y portafolios sin recalcular en cada request.

## Organización del proyecto

Puede vivir en `workers/prioritization/` o repo `blue-resilience-prioritization`.

```
workers/
├── prioritization/
│   ├── src/
│   │   ├── handler.py           # Entrypoint: schedule, event o API-triggered
│   │   ├── ranking.py           # v1: scoring ponderado, top celdas/regiones
│   │   ├── portfolio.py         # v2: optimización con constraints
│   │   ├── readers/
│   │   │   └── postgis_scores.py # Leer cell_scores_current, cell_features
│   │   └── writers/
│   │       └── postgis_results.py # Guardar rankings y portafolios
│   ├── tests/
│   ├── requirements.txt         # Incluir solver si v2 usa optimización (e.g. PuLP, OR-Tools)
│   └── template.yaml
└── ...
```

La API (M1) expone endpoints que leen estas tablas (rankings, portfolios) o que publican un job a SQS `prioritization-jobs` y devuelven job_id para consultar resultado más tarde.

## Stack técnico

- **Runtime**: AWS Lambda Python; si la optimización v2 es pesada, job en ECS o Step Functions con timeout mayor.
- **Cola**: SQS `prioritization-jobs` para requests bajo demanda desde la API.
- **Persistencia**: PostGIS/RDS (tablas de rankings y portfolios por tenant, fecha, parámetros).
- **Optimización (v2)**: librerías como PuLP, OR-Tools o similar para programación lineal/entera según el modelo.

## Componentes

| Componente | Responsabilidad |
|------------|-----------------|
| **Ranking (v1)** | Leer cell_scores_current (y opcionalmente cell_features); aplicar pesos por dimensión (risk, impact, priority, coverage); ordenar y filtrar por región; guardar top N celdas y top regiones. |
| **Portfolio (v2)** | Dado presupuesto, regiones permitidas y tipos de intervención, resolver problema de optimización (maximizar impacto/cobertura sujeto a constraints); salida: conjunto de celdas con tipo de intervención y presupuesto asignado. |
| **Reader** | Leer scores y features desde M6; filtrar por tenant/región según ABAC. |
| **Writer** | Persistir resultados en tablas (rankings, portfolio_plans) con metadatos (fecha, parámetros, tenant). |
| **Trigger handler** | Diferenciar invocación por EventBridge (schedule), por SQS (job desde API) o por evento de cambio en features (event-driven). |

## Desarrollo

### Flujo de trabajo

1. **Schedule**: EventBridge invoca la Lambda diariamente; calcula ranking global (o por región) y guarda en PostGIS; la API sirve el último ranking.
2. **On-demand**: la API publica mensaje a SQS `prioritization-jobs` con parámetros (presupuesto, regiones, tipo); el worker consume, ejecuta v1 y/o v2, guarda resultado y opcionalmente notifica (polling por job_id o webhook).
3. **Event-driven**: cuando M9 actualiza scores en celdas relevantes, se puede publicar mensaje para recalcular solo rankings afectados (opcional).

### Puntos de extensión

- Nuevos constraints en v2: restricciones de tiempo, capacidad operativa, etc.; extender modelo de optimización.
- Caché en API: la API puede cachear en Redis el último ranking/portfolio por clave (tenant, región) para no leer PostGIS en cada request.

## Inputs y outputs

- **Input**: cell_scores_current y cell_features desde M6; parámetros (presupuesto, regiones, tipos de intervención) cuando se invoca por API.
- **Output**: tablas de rankings (top celdas, top regiones) y portfolio_plans (celdas + tipo intervención + presupuesto); la API lee estas tablas o el resultado asociado a un job_id.

## Consideraciones

- **Consistencia**: rankings y portfolios deben basarse en la misma versión de scores (cell_scores_current); documentar si se usa snapshot por ejecución.
- **Rendimiento**: v2 puede ser costoso en tiempo; limitar tamaño del problema (número de celdas) o usar heurísticas; timeouts adecuados en Lambda/job.
- **Multi-tenant**: filtrar por tenant y regiones permitidas (ABAC) tanto en lectura como en escritura de resultados.

## Referencias cruzadas

- [M1. API Service](M01-api-service.md): expone rankings y portfolios; puede publicar jobs a prioritization-jobs.
- [M6. Geospatial Core](M06-geospatial-core.md): lectura de scores y features.
- [M9. Impact Engine](M09-impact-engine.md): alimenta cell_scores_current.
- [M12. Operations Module](M12-operations-module.md): los portfolios pueden convertirse en campañas/intervenciones.
