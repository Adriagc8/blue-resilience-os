# M11. Scenario Simulator (What-if)

## Resumen

Simula **escenarios what-if**: “si hacemos X intervenciones en estas celdas durante N semanas, ¿cómo cambian riesgos y scores?”. Usa modelos de efecto esperado por tipo de intervención, decaimiento temporal y estacionalidad básica; produce escenarios guardados y comparativas para apoyo a la decisión.

## Alcance

- **Modelos**: efecto esperado por tipo de intervención (reducción de riesgo, mejora de impacto); decaimiento temporal y estacionalidad básica.
- **Input**: plan hipotético (conjunto de celdas + tipos de intervención + duración) + baseline features/scores desde M6.
- **Output**: scenario_results (snapshots de scores/riesgos proyectados) y comparativas (antes/después, entre escenarios); persistencia en PostGIS para visualización en mapa y reportes.

## Organización del proyecto

Puede vivir en `workers/scenario/` o repo `blue-resilience-scenario`.

```
workers/
├── scenario/
│   ├── src/
│   │   ├── handler.py           # Entrypoint: request con plan hipotético
│   │   ├── models/
│   │   │   ├── intervention_effect.py  # Efecto por tipo intervención
│   │   │   ├── decay.py                # Decaimiento temporal
│   │   │   └── seasonality.py          # Estacionalidad básica
│   │   ├── simulator.py        # Orquestar proyección por pasos de tiempo
│   │   ├── readers/
│   │   │   └── postgis_baseline.py    # cell_features, cell_scores
│   │   └── writers/
│   │       └── postgis_scenarios.py   # scenario_results, metadatos
│   ├── tests/
│   ├── requirements.txt
│   └── template.yaml
└── ...
```

Si el cálculo es pesado (muchas celdas, muchos pasos), usar Step Functions o job segmentado (varias Lambdas o ECS) en lugar de una sola Lambda con timeout largo.

## Stack técnico

- **Runtime**: Python (Lambda si cabe en tiempo/memoria; si no, job con Step Functions o ECS).
- **Base de datos**: PostGIS para leer baseline (cell_features_*, cell_scores_current) y escribir scenario_results y metadatos de escenario.
- **Modelos**: implementación en Python de efectos por intervención, decaimiento y estacionalidad; versionar para evidence (M13).

## Componentes

| Componente | Responsabilidad |
|------------|-----------------|
| **Intervention effect model** | Por tipo de intervención, estimar cambio en riesgo/impacto por celda (p. ej. reducción de X% en plastic risk tras N semanas). |
| **Decay model** | Decaimiento temporal: cómo evoluciona el efecto en el tiempo (mantenimiento, degradación). |
| **Seasonality model** | Ajuste estacional básico (estación del año, patrones conocidos) para proyecciones más realistas. |
| **Simulator** | Dado plan hipotético (celdas + intervenciones + duración), iterar en pasos de tiempo aplicando modelos y producir series de scores/riesgos proyectados. |
| **Reader** | Leer baseline desde M6 (features y scores actuales) para las celdas del escenario. |
| **Writer** | Guardar scenario_results (por escenario_id, celda, paso de tiempo, scores/riesgos) y metadatos (parámetros del escenario, versión de modelos) en PostGIS. |

## Desarrollo

### Flujo de trabajo

1. La API (M1) recibe request de simulación (plan hipotético: celdas, tipos de intervención, duración); publica job a SQS o invoca Lambda directamente según diseño.
2. El worker lee el plan y el baseline desde PostGIS para las celdas afectadas.
3. Ejecuta la simulación paso a paso (p. ej. por semana): aplica efecto de intervención, decaimiento y estacionalidad; acumula resultados.
4. Escribe scenario_results y metadatos; la API puede ofrecer comparativas (mapas antes/después, tablas) leyendo estas tablas.
5. Opcional: generar snapshot estático por escenario para reportes (M13).

### Puntos de extensión

- Nuevo tipo de intervención: añadir parámetros en el modelo de efecto y documentar para evidence.
- Comparativa multi-escenario: guardar varios escenarios y ofrecer endpoint que compare dos o más por celda o por agregado.

## Inputs y outputs

- **Input**: plan hipotético (lista de celdas, tipo de intervención por celda, duración en semanas/meses); baseline desde M6 (cell_features_*, cell_scores_current).
- **Output**: scenario_results (tabla o vistas por escenario_id, h3_id, time_step, métricas proyectadas); metadatos de escenario (parámetros, versión de modelos) para trazabilidad y M13.

## Consideraciones

- **Rendimiento**: simular muchas celdas o muchos pasos puede ser costoso; limitar en API (límite de celdas) o procesar en job asíncrono con resultado por job_id.
- **Versionado de modelos**: guardar versión (y hash) de modelos de efecto/decay/seasonality para evidence y reproducibilidad.
- **Incertidumbre**: los resultados son proyectados; documentar en UI y reportes que son escenarios what-if, no predicciones garantizadas.

## Referencias cruzadas

- [M1. API Service](M01-api-service.md): expone solicitud de simulación y consulta de resultados.
- [M6. Geospatial Core](M06-geospatial-core.md): baseline y tabla scenario_results.
- [M9. Impact Engine](M09-impact-engine.md): modelos de impacto pueden reutilizarse o alinearse con el simulador.
- [M12. Operations Module](M12-operations-module.md): tipos de intervención alineados con el catálogo operativo.
- [M13. Reporting & Evidence Packs](M13-reporting-evidence-packs.md): incluir escenarios y versiones de modelos en evidence.
