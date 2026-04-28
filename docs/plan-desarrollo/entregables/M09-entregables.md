# M9. Impact Engine — Entregables (descripción extensa)

El Impact Engine calcula los **componentes de impacto** por celda (Biodiversity, plastic risk, socioeconomic, blue carbon) y los **agrega** en scores; escribe en **cell_impact_components_*** y **cell_scores_current**. Se dispara por schedule, por evento o por request API vía SQS.

Referencia: [../../modulos/M09-impact-engine.md](../../modulos/M09-impact-engine.md).

---

## M9.1 — Lectura cell_features_* desde PostGIS para celdas a recalcular

### Descripción

El motor debe **leer** desde PostGIS las tablas **cell_features_daily**, **cell_features_weekly**, **cell_features_monthly** (y las que existan según M6) para el conjunto de celdas a recalcular. Ese conjunto puede ser "todas las celdas" (job diario completo) o un **delta** (solo celdas cuyas features han cambiado desde la última ejecución). La query debe filtrar por ventana temporal si se procesa por ventana y debe ser eficiente (índices por h3_id y window).

### Qué desarrollar

- Implementar en el worker (Python o el lenguaje elegido) un módulo **readers** o **load_features** que: 1) Reciba parámetros (lista de h3_ids opcional, ventana opcional, límite). 2) Ejecute SELECT sobre cell_features_daily (y weekly, monthly) con WHERE h3_id = ANY($1) y window_start dentro del rango si aplica. 3) Devuelva estructuras de datos (listas o DataFrames) con las métricas necesarias para los componentes (volumen cleanup, señales IoT, etc.). Documentar el contrato de salida (columnas y tipos) según M6.
- Si se soporta delta: consultar una tabla de "última ejecución" o de "celdas modificadas" para restringir el conjunto; si no, procesar todas las celdas con datos en features (query con DISTINCT h3_id).
- Manejar conexión a PostGIS (connection pool, timeouts); leer en lotes si el volumen es grande para no agotar memoria.

### Tests

- **Integración**: insertar en cell_features_daily filas de prueba para un conjunto de h3_ids conocidos; ejecutar el reader con esa lista de h3_ids; comprobar que la salida contiene exactamente esas celdas y que las columnas de métricas tienen los valores insertados. Query sin resultados (h3_ids inexistentes) → salida vacía sin error.
- Test con BD de test o contenedor Postgres; limpiar datos después.

### Criterios de verificación (entregable completo)

1. La query por ventana y/o por lista de celdas devuelve los datos esperados y el formato es el que consumen los componentes.
2. Un test con datos de prueba verifica que el reader devuelve las filas correctas y que los datos se usan en el siguiente paso (cálculo).

---

## M9.2 — Componentes: Biodiversity, plastic risk, socioeconomic, blue carbon

### Descripción

Cada **componente** de impacto es un cálculo (o llamada a servicio externo) que recibe las features de una celda y devuelve un valor o un vector de valores. **Biodiversity Impact Index**: puede ser un modelo interno o black box (API externa). **Plastic risk reduction**: riesgo/impacto por tipo de plástico (material, tamaño, persistencia) a partir de features de cleanup y tipos. **Socioeconomic relevance**: ponderación por turismo, pesca, población, infraestructura (datos de features o capas de referencia). **Blue carbon proxy**: indicador por hábitats de carbono (manglares, pastos) desde features. Cada uno debe tener interfaz clara (input: dict o row; output: número o dict de sub-indicadores) y estar documentado.

### Qué desarrollar

- Implementar (o integrar) cada componente como función o clase: compute_biodiversity(features), compute_plastic_risk(features), compute_socioeconomic(features), compute_blue_carbon(features). Entrada: estructura con las métricas de la celda (y opcionalmente geometría o región). Salida: valor numérico o dict (ej. { "biodiversity_index": 0.7, "plastic_risk": 0.3 }). Si algún componente es externo (API), implementar cliente con timeout y manejo de fallos; en tests usar mock.
- Documentar en código o en M09 qué inputs usa cada componente y qué unidades tienen las salidas (0–1, 0–100, etc.). Versionar la fórmula o el modelo (constante MODEL_VERSION o en config) para que M13 pueda referenciarla en evidence packs.
- Para datos no disponibles (ej. blue carbon sin capa), devolver null o valor por defecto y documentar.

### Tests

- **Unitarios**: para cada componente, un input fijo (features de fixture) → salida esperada (valor conocido o dentro de un rango). Si el componente es determinista, assert de igualdad; si es aproximado, assert de rango. Mock para componentes que llaman a APIs externas.
- Test de integración: pipeline completo para una celda (features de fixture → todos los componentes → agregación); comprobar que no hay excepción y que la salida tiene la estructura esperada (dict con keys de cada componente).

### Criterios de verificación (entregable completo)

1. Cada componente está implementado (o mockeado) y devuelve una salida con formato documentado.
2. Los tests unitarios con inputs fijos producen salidas esperadas (o dentro de rango); la suite pasa.

---

## M9.3 — Agregación en score(s) por celda; versionado de fórmula para M13

### Descripción

Los valores de los componentes se **agregan** en uno o varios **scores** por celda (ej. score_risk, score_impact, score_priority, score_coverage) según una fórmula (ponderación, media, mínimo/máximo). El resultado se escribe en **cell_impact_components_*** (valores por componente) y en **cell_scores_current** (scores consolidados). La **versión del modelo** o fórmula debe quedar registrada (columna model_version o en metadatos) para que M13 pueda incluirla en el evidence pack y permitir reproducibilidad.

### Qué desarrollar

- Implementar función **aggregate** que reciba los resultados de cada componente y devuelva un dict con score_risk, score_impact, score_priority, score_coverage (y los que se definan). Fórmula: por ejemplo media ponderada o combinación lineal; documentar en M09.
- **Writer**: upsert en cell_impact_components_* (h3_id, biodiversity_index, plastic_risk, socioeconomic, blue_carbon, window si aplica) y upsert en cell_scores_current (h3_id, score_risk, score_impact, score_priority, score_coverage, model_version, updated_at). model_version desde constante o config (ej. "v1.0").
- Asegurar que cell_scores_current tiene una sola fila por h3_id (ON CONFLICT (h3_id) DO UPDATE).

### Tests

- **Unitario**: agregación con componentes fijos (biodiversity=0.8, plastic_risk=0.2, ...) → scores calculados correctamente según la fórmula documentada.
- **Integración**: ejecutar el engine para una celda (features de fixture); comprobar que en cell_impact_components_* y cell_scores_current hay una fila con ese h3_id, que los valores coinciden con lo esperado y que model_version está presente.
- Re-ejecución con los mismos datos → misma salida (determinismo); no duplicar filas.

### Criterios de verificación (entregable completo)

1. Los scores se escriben en cell_scores_current y los componentes en cell_impact_components_* (si existe la tabla).
2. La versión del modelo (model_version) se guarda y está documentada para su uso en M13.

---

## M9.4 — Triggers: EventBridge (schedule), SQS (request API), evento por cambios

### Descripción

El Impact Engine puede ejecutarse por **varios disparadores**: 1) **EventBridge (schedule)**: regla cron (ej. diaria a las 02:00 UTC) que invoca la Lambda o lanza un job. 2) **SQS**: la API (M1) o otro servicio publica un mensaje "recalculate impact" con parámetros (lista de celdas o "all"); el worker consume y ejecuta. 3) **Evento por cambios**: cuando M7 actualiza features en celdas, publicar mensaje a una cola "impact-recalc" con las celdas afectadas; el worker procesa solo ese delta. Al menos uno de estos disparadores debe estar implementado y documentado.

### Qué desarrollar

- Configurar **EventBridge rule** con expresión cron (0 2 * * ? para diario a las 02 UTC); target: Lambda del Impact Engine (o Step Function que orqueste). La Lambda debe poder ejecutarse sin parámetros (recalcular todas las celdas) o con payload con lista de h3_ids.
- Si se usa **SQS**: crear cola impact-recalc-jobs (o similar); la Lambda tiene event source mapping desde esa cola; el payload del mensaje puede ser { "h3_ids": [...] } o { "full_refresh": true }. Documentar en M1 cómo la API publica a esta cola cuando el usuario solicita un recálculo (si se expone ese endpoint).
- Si se usa **evento por cambios**: en M7, tras escribir en cell_features, publicar mensaje a impact-recalc con las celdas modificadas; el worker procesa solo esas celdas. Documentar el formato del mensaje.
- README del repo del engine: describir los triggers y cómo probarlos (invocar Lambda con evento mock, o publicar mensaje de prueba en SQS).

### Tests

- **Trigger**: invocar la Lambda con un evento que simule EventBridge (event vacío o con parámetros) o con un evento SQS con un mensaje { "h3_ids": ["abc123"] }; comprobar que la Lambda ejecuta, lee features para esa celda (o todas), calcula y escribe en cell_scores_current. No es estrictamente necesario probar EventBridge en CI; puede ser test manual o en entorno de staging.
- Test de integración con invocación directa: evento con lista de 1–2 celdas; verificar que al finalizar hay filas actualizadas en cell_scores_current para esas celdas.

### Criterios de verificación (entregable completo)

1. Al menos un trigger (schedule, SQS o evento por cambios) está configurado y documentado.
2. Una ejecución del engine (por invocación directa o por trigger) actualiza correctamente las tablas de salida.

---

## M9.5 — Tests con datos de prueba y consistencia de scores

### Descripción

La suite de tests del Impact Engine debe usar **datos de prueba** (fixtures de features) y comprobar que los **scores** son **consistentes**: misma entrada produce misma salida (determinismo), y que casos límite (features vacías, valores nulos, una sola componente disponible) se manejan sin error y producen scores coherentes (por ejemplo 0 o null cuando no hay datos).

### Qué desarrollar

- Fixtures: archivos o generadores con features para celdas de prueba (una con datos completos, una con datos parciales, una con todas las métricas en 0). Incluir en tests/fixtures/.
- Tests: 1) **Determinismo**: ejecutar el engine dos veces con el mismo fixture; assert de que los scores escritos en BD (o devueltos) son idénticos. 2) **Límites**: features vacías o solo una métrica → el engine no lanza y escribe scores (0 o valores por defecto documentados). 3) **Consistencia**: para un conjunto de celdas, comprobar que los scores están en el rango esperado (ej. 0–1) y que celdas con más presión tienen score_risk mayor que celdas con menos (si el modelo lo garantiza).
- Ejecutar la suite en CI; todos los tests pasan.

### Tests

- Test de determinismo: dos ejecuciones con mismo input → mismo output (comparar scores en BD o en return).
- Test con fixture "empty": features con ceros o nulls → no excepción; scores en 0 o null según diseño.
- Test de rango: todos los scores en cell_scores_current para el fixture están entre 0 y 1 (o el rango definido).
- Suite en CI: pytest o equivalente; reporte verde.

### Criterios de verificación (entregable completo)

1. La misma entrada produce la misma salida en dos ejecuciones (determinismo).
2. Los casos límite (datos vacíos, parciales) están cubiertos y no provocan fallos; los scores están en el rango documentado.
