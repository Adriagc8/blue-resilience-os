# M9. Impact Engine (Biodiversity + Plastic Risk + Socioeconomic)

## Resumen

Servicio o worker que **calcula los componentes de impacto por celda** y genera el “impact profile”: Biodiversity Impact Index, plastic risk reduction, relevancia socioeconómica (turismo, pesca, población, infraestructura) y proxy de blue carbon. Lee cell_features_* (M6), aplica modelos (internos o black box) y escribe cell_impact_components_* y cell_scores_current.

## Alcance

- **Componentes de impacto**:
  - Biodiversity Impact Index (servicio interno; puede ser black box).
  - Plastic risk reduction (por material, tamaño, persistencia).
  - Socioeconomic relevance (turismo, pesca, población, infraestructura).
  - Blue carbon proxy (hábitats de carbono).
- **Salida**: features consolidadas y scores por celda (cell_impact_components_* y cell_scores_current en M6).
- Ejecución: Lambda(s) Python o Step Functions con múltiples Lambdas si un componente es pesado.

## Organización del proyecto

Puede vivir en `workers/impact/` o repo `blue-resilience-impact`.

```
workers/
├── impact/
│   ├── src/
│   │   ├── handler.py           # Orquestación: leer features, llamar componentes, escribir
│   │   ├── components/
│   │   │   ├── biodiversity.py  # Biodiversity Impact Index
│   │   │   ├── plastic_risk.py   # Plastic risk reduction
│   │   │   ├── socioeconomic.py # Turismo, pesca, población, infra
│   │   │   └── blue_carbon.py   # Proxy hábitats carbono
│   │   ├── aggregation.py       # Consolidar componentes en score global por celda
│   │   └── writers/
│   │       └── postgis_scores.py
│   ├── tests/
│   ├── requirements.txt
│   └── template.yaml
└── ...
```

Cada componente puede ser un módulo interno o una llamada a un servicio/API externa (p. ej. Biodiversity Index como black box); documentar interfaces y versiones de modelo para evidence (M13).

## Stack técnico

- **Runtime**: AWS Lambda Python; si el cálculo es pesado, Step Functions + varias Lambdas (una por componente) o job en ECS.
- **Base de datos**: PostGIS (lectura de cell_features_*, escritura de cell_impact_components_* y cell_scores_current).
- **Modelos**: lógica en Python o integración con servicios externos; versionar modelos para hashes en evidence (M13).

## Componentes

| Componente | Responsabilidad |
|------------|-----------------|
| **Biodiversity Impact Index** | Cálculo o llamada a servicio que devuelve índice de impacto en biodiversidad por celda; puede usar features de hábitats, especies, etc. |
| **Plastic risk reduction** | Riesgo/impacto por tipo de plástico (material, tamaño, persistencia); inputs desde cell_features (cleanup, tipos de material). |
| **Socioeconomic relevance** | Ponderación por turismo, pesca, población, infraestructura; datos pueden venir de features o de capas de referencia. |
| **Blue carbon proxy** | Indicador por hábitats de carbono (manglares, pastos marinos, etc.) desde features o capas. |
| **Aggregation** | Combinar los componentes en un score (o varios) por celda y escribir en cell_scores_current y opcionalmente en cell_impact_components_*. |
| **Writer** | Upsert en tablas M6; manejar versionado de modelo si se guarda en metadatos para evidence. |

## Desarrollo

### Flujo de trabajo

1. **Trigger**: por schedule (diario), por evento (nuevas features en celdas afectadas) o por request API (recalcular bajo demanda).
2. Leer cell_features_daily/weekly/monthly para el conjunto de celdas a recalcular (todas o delta).
3. Por cada celda (o por lotes): ejecutar cada componente (biodiversity, plastic_risk, socioeconomic, blue_carbon); obtener valores intermedios.
4. Agregar en score(s) según fórmula acordada; escribir en cell_impact_components_* y cell_scores_current.
5. Opcional: publicar mensaje a cola para M10 (priorización) o para notificación.

### Puntos de extensión

- Añadir nuevo componente de impacto: nuevo módulo en `components/`, entrada en agregación y posible nueva columna o tabla en M6.
- Cambio de fórmula o versión de modelo: versionar en metadatos y documentar en evidence (M13) para auditoría.

## Inputs y outputs

- **Input**: cell_features_daily, cell_features_weekly, cell_features_monthly (y tablas auxiliares si las hay) desde M6.
- **Output**: cell_impact_components_* (valores por componente por celda) y cell_scores_current (scores consolidados) en PostGIS; opcional metadatos de versión de modelo para M13.

## Consideraciones

- **Rendimiento**: procesar por lotes de celdas; usar índices en PostGIS; si un componente es muy costoso, separarlo en Lambda o job dedicado.
- **Versionado de modelos**: guardar versión (y hash si aplica) del modelo o fórmula para que los evidence packs (M13) puedan referenciarlos.
- **Black box**: si Biodiversity (u otro) es servicio externo, documentar contrato y manejo de fallos/timeouts.

## Referencias cruzadas

- [M6. Geospatial Core](M06-geospatial-core.md): tablas de entrada y salida.
- [M10. Prioritization & Portfolio Builder](M10-prioritization-portfolio.md): consume scores para rankings y portafolios.
- [M11. Scenario Simulator](M11-scenario-simulator.md): puede reutilizar componentes para what-if.
- [M13. Reporting & Evidence Packs](M13-reporting-evidence-packs.md): hashes y versiones de modelos en evidence.
