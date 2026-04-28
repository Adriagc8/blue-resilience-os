# M8. Quality Control & Anomaly Detection — Entregables (descripción extensa)

El módulo de control de calidad ejecuta **checks** (GPS imposible/saltos, duplicados, pesos anómalos, sensores fuera de rango) y produce **quality_flag** y **confidence_score**. Se integra en el pipeline ETL (M7) o como etapa posterior; por defecto **no bloquea** el ingest, solo marca.

Referencia: [../../modulos/M08-quality-control-anomaly.md](../../modulos/M08-quality-control-anomaly.md).

---

## M8.1 — Checks: GPS imposible/saltos, duplicados, pesos anómalos, sensores fuera de rango

### Descripción

Cada **check** es una función que recibe el evento (o datos normalizados) y devuelve un resultado: ok, warning o failed, y opcionalmente un **confidence_score** (0–1). **GPS**: coordenadas en mar/tierra imposibles para el contexto, o saltos espacio-temporales incoherentes (velocidad imposible). **Duplicados**: mismo hash de imagen o mismo (lat, lon, timestamp) ya visto. **Pesos anómalos**: outliers respecto a la distribución por tipo de material o celda (media ± N desv). **Sensores**: lecturas fuera del rango físico (temperatura, pH, etc.). Todos deben ser configurables (umbrales) y documentados.

### Qué desarrollar

- Implementar en Python (o el lenguaje del pipeline) un módulo **checks** con funciones: check_gps(payload), check_duplicates(payload, store), check_weights(payload, context), check_sensors(payload). Cada una devuelve un dict con quality_flag ("ok"|"warning"|"failed") y opcionalmente confidence_score y detalle (ej. "gps_failed", "duplicate_photo").
- **GPS**: validar que (lat, lon) esté en un bounding box permitido (ej. país o zona marina); opcionalmente comparar con el punto anterior del mismo dispositivo y rechazar si la distancia/tiempo implica velocidad imposible.
- **Duplicados**: mantener un store (Redis o Postgres) de hashes de imagen o de (event_id, lat, lon, date); si el hash o la clave ya existe, marcar duplicate.
- **Pesos**: calcular media y desviación por celda o por tipo de material (desde histórico o desde el mismo batch); marcar failed si el peso está fuera de [mean - k*std, mean + k*std] con k configurable.
- **Sensores**: definir rangos por tipo de sensor (ej. temp [−5, 45], pH [0, 14]); marcar failed si la lectura está fuera.
- Configuración: umbrales en archivo YAML o variables de entorno; documentar en README.

### Tests

- **Unitarios por check**: datos **válidos** (coordenadas en zona permitida, peso dentro de rango, sensor en rango) → quality_flag "ok" (o "warning" si hay criterio intermedio). Datos **inválidos** (coordenadas en mar para evento de tierra, peso 10x la media, sensor temp=100) → "failed" y detalle en la respuesta. Casos **borderline** (en el límite del umbral) → "warning" o "ok" según definición.
- Fixtures con eventos sintéticos por categoría (válido, inválido, borderline); assert del flag y opcionalmente del confidence_score.
- Suite en CI que ejecute todos los checks con al menos un caso por categoría; todos los tests pasan.

### Criterios de verificación (entregable completo)

1. Cada check (GPS, duplicados, pesos, sensores) está implementado y devuelve quality_flag (y confidence cuando aplique).
2. Los tests unitarios cubren casos válidos, inválidos y al menos un borderline por check; la suite pasa.

---

## M8.2 — Integración en pipeline (dentro de M7 o Lambda separada); persistencia de flags

### Descripción

Los resultados de los checks deben **integrarse** en el flujo de datos: o bien como un paso más dentro del worker ETL (M7) tras el enriquecimiento, o en una Lambda separada que lee desde cola o desde PostGIS y actualiza una tabla de flags. Los valores **quality_flag** y **confidence_score** deben **persistirse** (PostGIS: columna en cell_features o tabla event_quality) para que la API y los reportes puedan filtrar o advertir.

### Qué desarrollar

- **Opción A**: en M7, después de enriquecer, llamar a las funciones de check con el evento normalizado; adjuntar quality_flag y confidence_score al objeto que se escribe en S3 y en PostGIS (añadir columnas en cell_features_* o escribir en tabla event_quality con event_id, flags).
- **Opción B**: Lambda separada que consume mensajes (eventos ya procesados por M7) o lee desde PostGIS, ejecuta los checks y actualiza una tabla event_quality (event_id, quality_flag, confidence_score, check_details JSON).
- Decidir comportamiento por defecto: si quality_flag es "failed", ¿se rechaza el evento (no se escribe en curated/features) o se escribe con el flag para análisis posterior? Documentar y hacer configurable (config: reject_on_failed true/false).
- Esquema de BD: si se usan columnas en cell_features, migración en M6 o en el repo de workers; si es tabla separada, crear event_quality (event_id, quality_flag, confidence_score, details, created_at).

### Tests

- **Integración**: procesar un evento que contenga un dato anómalo (ej. peso muy alto o coordenada fuera de zona); comprobar que en PostGIS (o en la tabla event_quality) se ha guardado quality_flag y confidence_score; comprobar que el evento sigue en el pipeline (no se bloquea) si la config es no rechazar, o que no se escribe si la config es rechazar.
- Test con config reject_on_failed=true: evento con check failed no debe escribir en curated ni en cell_features (o debe marcarse como rechazado en una tabla de eventos rechazados).

### Criterios de verificación (entregable completo)

1. Los flags (quality_flag, confidence_score) se persisten en PostGIS (en cell_features o en tabla dedicada).
2. El comportamiento por defecto es no bloquear (solo marcar); existe opción configurable para rechazar cuando el check falle.

---

## M8.3 — Configuración de umbrales y opción rechazar vs marcar

### Descripción

Los **umbrales** de cada check (k para outliers, rangos de sensores, bounding box para GPS) y la opción **rechazar vs solo marcar** cuando quality_flag es "failed" deben ser **configurables** (archivo de config, variables de entorno o tabla de parámetros) y **documentados**. Así se puede ajustar por entorno o por tenant sin cambiar código.

### Qué desarrollar

- Archivo de configuración (config/qc.yaml o .env) con secciones por check: gps (bbox o lista de polígonos), duplicates (ttl_days), weights (k_std, min_samples), sensors (ranges por sensor_type). Añadir opción global reject_on_failed: true/false.
- Cargar la config al inicio del worker o de la Lambda; pasar los umbrales a las funciones de check. Si no existe config, usar valores por defecto documentados.
- Documentar en README cada parámetro, unidades y efecto (ej. "k_std: 3 → falla si peso > media + 3*desv").

### Tests

- **Unitario**: ejecutar check_weights con umbral k_std=2 en config; peso justo por encima de media+2*std → "failed"; con k_std=4 el mismo peso → "ok".
- **Integración con rechazo**: config reject_on_failed=true; evento con check failed → no se escribe en curated/cell_features (o se escribe en tabla de rechazados). Con reject_on_failed=false → se escribe con flag "failed".

### Criterios de verificación (entregable completo)

1. La configuración está documentada y los umbrales son modificables sin cambiar código.
2. Un test verifica que con reject_on_failed activo, un evento que falla el check no continúa el flujo de escritura normal.

---

## M8.4 — Tests con datos sintéticos (válidos, inválidos, borderline)

### Descripción

Para garantizar cobertura y regresión, debe existir una **suite de tests** que use **datos sintéticos** (fixtures): eventos válidos (todos los checks pasan), inválidos (al menos un check falla) y borderline (en el límite del umbral, resultado warning o ok según definición). Los fixtures pueden ser archivos JSON o generados en código.

### Qué desarrollar

- Crear carpeta tests/fixtures/ (o data/) con archivos o generadores: valid_cleanup.json, invalid_gps.json, invalid_weight_outlier.json, borderline_sensor.json, etc.
- Tests que carguen cada fixture, ejecuten el pipeline de checks (y opcionalmente el flujo completo hasta persistencia) y comprueben el resultado esperado (quality_flag, confidence_score). Incluir al menos un caso por categoría (válido, inválido, borderline) y por tipo de check cuando sea posible.
- Ejecutar la suite en CI (pytest o unittest); todos deben pasar. Documentar en README cómo añadir nuevos fixtures.

### Tests

- La suite incluye: 1) Al menos un fixture válido por tipo de evento relevante. 2) Al menos un fixture inválido por cada check (GPS, duplicado, peso, sensor). 3) Al menos un fixture borderline. 4) Assert de quality_flag (y opcionalmente confidence_score) en cada test.
- npm test o pytest ejecuta la suite y el reporte muestra todos los tests en verde.

### Criterios de verificación (entregable completo)

1. Existe al menos un caso de test por categoría (válido, inválido, borderline) usando datos sintéticos.
2. La suite de tests de QC pasa en CI y está documentada.
