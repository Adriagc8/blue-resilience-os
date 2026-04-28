# M6. Geospatial Core (PostGIS + H3)

## Resumen

Capa que convierte **señales y operaciones** en métricas y scores por **celda H3** y por **ventana temporal**. Define el grid, las tablas operacionales (celdas, features por día/semana/mes, scores actuales) y los índices necesarios para consultas rápidas por la API y los workers.

## Alcance

- Definir el **grid H3** (resolución por país o escala).
- Mantener tablas: **cells** (geometría, h3_id, región, flags), **cell_features_{daily|weekly|monthly}**, **cell_scores_current**.
- Índices geoespaciales y temporales para rendimiento.
- Los eventos con geolocalización se asignan a una celda H3; las métricas se agregan por ventana temporal; los scores se recalculan a demanda o por trigger.

## Organización del proyecto

El núcleo geoespacial se implementa en **PostgreSQL + PostGIS** y puede documentarse/versionarse junto a la base de datos (migraciones) en el repo de API, en un repo compartido de “core” o en el de workers que escriben en PostGIS.

Estructura sugerida (ejemplo en monorepo):

```
shared/   o blue-resilience-core
├── db/
│   ├── migrations/
│   │   ├── 001_cells.sql
│   │   ├── 002_cell_features_daily.sql
│   │   ├── 003_cell_features_weekly_monthly.sql
│   │   ├── 004_cell_scores_current.sql
│   │   └── 005_indexes_geospatial.sql
│   └── seeds/
│       └── h3_resolution_config.sql   # Resolución por región si aplica
├── docs/
│   └── geospatial-model.md            # Esquema lógico, H3 resolution
└── ...
```

En los workers (Python) se usa la librería **H3** para convertir lat/lon a `h3_id`; la API y los workers leen/escriben las tablas definidas aquí.

## Stack técnico

- **Base de datos**: RDS PostgreSQL con extensión PostGIS.
- **Librería H3**: usada en workers (Python: `h3`) para resolución de celdas; la resolución (p. ej. 7 u 8) se define por país o escala.
- **Consultas**: PostGIS para geometrías, joins espaciales y agregaciones por ventana temporal.

## Componentes

| Componente | Responsabilidad |
|------------|-----------------|
| **Tabla cells** | Catálogo de celdas: geom (geometría PostGIS), h3_id, región administrativa, flags (activa, tipo, etc.). Puede poblarse por precomputación del grid o generarse bajo demanda. |
| **Tablas cell_features_{daily,weekly,monthly}** | Métricas agregadas por celda y ventana temporal: volumen de cleanup, señales IoT, resultados de laboratorio, etc. Una fila por (h3_id, ventana). |
| **Tabla cell_scores_current** | Scores consolidados por celda (riesgo, impacto, prioridad, cobertura) que consumen la API (M1) y el módulo de priorización (M10). |
| **Índices** | Índices espaciales (GIST) en geom; índice en (h3_id, window_start) para features; índice en h3_id y región para cells y scores. |
| **Resolución H3** | Configuración (por país o global) de la resolución del grid (p. ej. 7 para ~5 km²) para consistencia en todo el sistema. |

## Desarrollo

### Flujo de datos

1. **Eventos con geoloc**: el worker ETL (M7) obtiene lat/lon del evento, calcula `h3_id` con H3, y hace upsert en `cell_features_*` para la ventana correspondiente (día/semana/mes).
2. **Celdas**: la tabla `cells` puede rellenarse al vuelo cuando aparece un nuevo `h3_id` o precomputarse para la zona de interés.
3. **Scores**: el Impact Engine (M9) y/o el módulo de priorización (M10) leen `cell_features_*`, calculan scores y escriben en `cell_scores_current` (o tablas intermedias de componentes de impacto).

### Migraciones y versionado

- Cada cambio de esquema (nueva columna, nueva tabla) debe ser una migración reversible cuando sea posible.
- Documentar en este doc o en geospatial-model.md el significado de cada tabla y columna clave.

### Puntos de extensión

- Añadir nueva métrica en `cell_features_*`: nueva columna o nueva tabla de features; actualizar ETL (M7) y motores que calculan scores (M9, M10).
- Cambiar resolución H3 en una región: requiere decisión de producto y posible reprocesado de datos históricos.

## Inputs y outputs

- **Input**: eventos con coordenadas (desde M7); actualizaciones de scores desde M9/M10.
- **Output**: tablas consultadas por la API (mapa, rankings), por M9 (cálculo de impacto), M10 (priorización), M11 (simulaciones) y M12 (operaciones por celda).

Los formatos de filas (tipos de datos, nombres de columnas) deben ser estables y documentados para que todos los consumidores estén alineados.

## Consideraciones

- **Rendimiento**: índices espaciales y temporales son críticos; evitar full scan en tablas grandes; la API debe usar límites y filtros por bbox/región/ventana.
- **Consistencia**: una sola resolución H3 por “dominio” (o por país) evita inconsistencias entre módulos; documentar la resolución elegida.
- **Ventanas temporales**: daily/weekly/monthly deben tener definiciones claras (UTC, agregación) para que ETL y reportes sean reproducibles.
- **Escalabilidad**: si el volumen de celdas crece mucho, considerar particionamiento por tiempo o por región en las tablas de features.

## Referencias cruzadas

- [M0. Principios del sistema](M00-principios-sistema.md): todo cálculo proyectado a grid H3 con ventanas temporales.
- [M1. API Service](M01-api-service.md): lee cells y cell_scores para mapa y rankings.
- [M7. ETL / Normalization Workers](M07-etl-normalization-workers.md): escribe cell_features_* desde eventos.
- [M9. Impact Engine](M09-impact-engine.md): lee features y escribe scores/componentes.
- [M10. Prioritization & Portfolio Builder](M10-prioritization-portfolio.md): lee scores y features para rankings y portafolios.
- [M11. Scenario Simulator](M11-scenario-simulator.md): usa features y scores para what-if.
