# M8. Quality Control & Anomaly Detection

## Resumen

Capa de **control de calidad** para reducir basura y fraude y marcar **incertidumbre** en los datos. Ejecuta checks (GPS imposible, rutas raras, fotos duplicadas, pesos anómalos, sensores fuera de rango) y produce `quality_flag` y `confidence_score`. No bloquea siempre el ingest: puede “marcar” y permitir que los datos sigan con flags para análisis posterior.

## Alcance

- **Checks**: GPS imposible o rutas incoherentes; fotos duplicadas; pesos anómalos; sensores fuera de rango.
- **Salida**: `quality_flag` (p. ej. ok, warning, failed) y `confidence_score` (opcional) por evento o por celda.
- Integración en el pipeline ETL (M7) o como etapa posterior (worker dedicado que lee desde cola o desde PostGIS).
- Persistencia de flags en PostGIS/RDS para que la API y los reportes puedan filtrar o advertir.

## Organización del proyecto

Puede ser un **módulo dentro del repo de workers** (junto a ETL) o un repo separado `blue-resilience-qc`.

```
workers/
├── qc/
│   ├── src/
│   │   ├── handler.py           # Lambda o job entrypoint
│   │   ├── checks/
│   │   │   ├── gps.py           # Coordenadas imposibles, saltos raros
│   │   │   ├── duplicates.py    # Fotos/eventos duplicados
│   │   │   ├── weights.py       # Pesos anómalos (outliers)
│   │   │   └── sensors.py       # Rangos de sensores
│   │   ├── scoring.py          # Agregar quality_flag, confidence_score
│   │   └── writers/
│   │       └── postgis_flags.py # Persistir flags en tablas M6 o propias
│   ├── tests/
│   ├── requirements.txt
│   └── template.yaml
└── ...
```

Alternativa: las funciones de check pueden vivir dentro de M7 (enrichment) y solo este módulo documenta las reglas y la semántica de los flags; la implementación se reparte entre M7 y un worker ligero que actualiza flags a posteriori.

## Stack técnico

- **Runtime**: Lambda Python (simple) o job dedicado (EC2/ECS) si el volumen o la complejidad crecen.
- **Persistencia**: PostGIS/RDS para guardar quality_flag y confidence_score (por event_id o por celda/ventana).
- **Entrada**: desde cola SQS (eventos ya normalizados por M7) o lectura desde PostGIS (cell_features_*) para recalcular flags en lote.

## Componentes

| Componente | Responsabilidad |
|------------|-----------------|
| **Check GPS** | Validar que las coordenadas sean posibles (no en mar/ tierra según contexto); detectar saltos temporales o espaciales incoherentes (rutas raras). |
| **Check duplicados** | Detectar fotos duplicadas (hash de imagen o metadata) o eventos duplicados (mismo lugar/tiempo). |
| **Check pesos** | Detectar pesos anómalos (outliers estadísticos por tipo de material o celda). |
| **Check sensores** | Validar que las lecturas de sensores estén dentro de rangos válidos (temperatura, pH, etc.). |
| **Scoring** | Asignar quality_flag (ej. ok / warning / failed) y opcionalmente confidence_score; reglas configurables por tipo de evento. |
| **Writer** | Persistir flags en tabla de eventos o en cell_features (columna quality_flag, confidence_score) para que la API y los reportes los usen. |

## Desarrollo

### Flujo de trabajo

- **Opción A (en pipeline ETL)**: M7 llama a las funciones de check durante el enriquecimiento; el resultado (flags) se escribe junto con las features en PostGIS.
- **Opción B (worker posterior)**: un worker consume mensajes (eventos ya procesados por M7) o lee desde PostGIS, ejecuta los checks, y actualiza una tabla de flags o columnas en cell_features.

Comportamiento ante fallo de check: **no bloquear siempre**. Configurar por tipo de check si “failed” implica rechazar el evento (y enviar a DLQ) o solo marcar y permitir que el dato siga con flag para filtrado en consultas y reportes.

### Puntos de extensión

- Añadir nuevo check: nueva función en `checks/`, criterios documentados, y actualización del scoring para combinar con el resto.
- Umbrales configurables por tenant o región (parámetros en config o BD).

## Inputs y outputs

- **Input**: evento normalizado (payload o fila de features) con geoloc, métricas, referencias a fotos/sensores según el tipo.
- **Output**: `quality_flag`, `confidence_score` y opcionalmente detalle por check (ej. gps_failed, duplicate_photo); persistidos en PostGIS para uso en API y reporting.

## Consideraciones

- **No bloqueante por defecto**: marcar con flags permite auditoría y filtrado sin perder datos; rechazar solo cuando la política lo exija (ej. sensores críticos fuera de rango).
- **Rendimiento**: si los checks son costosos (p. ej. comparación de imágenes), ejecutar en worker asíncrono y no en el path crítico de M7.
- **Auditoría**: guardar qué checks fallaron y con qué valores facilita mejorar reglas y cumplimiento (M15).

## Referencias cruzadas

- [M6. Geospatial Core](M06-geospatial-core.md): persistencia de flags en features o tablas asociadas.
- [M7. ETL / Normalization Workers](M07-etl-normalization-workers.md): integración de QC en el pipeline o consumo de datos ya normalizados.
- [M13. Reporting & Evidence Packs](M13-reporting-evidence-packs.md): incluir quality flags en reportes y evidence.
