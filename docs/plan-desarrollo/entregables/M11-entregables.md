# M11. Scenario Simulator — Entregables (descripción extensa)

El Scenario Simulator ejecuta **simulaciones what-if**: dado un plan hipotético (celdas + intervenciones + duración), proyecta cómo evolucionarían scores y riesgos en el tiempo usando modelos de **efecto por intervención**, **decaimiento** y **estacionalidad**. Escribe resultados en **scenario_results** y la API expone solicitud y consulta por job_id.

Referencia: [../../modulos/M11-scenario-simulator.md](../../modulos/M11-scenario-simulator.md).

---

## M11.1 — Modelos: efecto por intervención, decaimiento, estacionalidad (parámetros configurables)

### Descripción

Cada **modelo** debe ser una función o clase con **parámetros configurables** (archivo config o constantes) para poder ajustar sin cambiar código. **Efecto por intervención**: dado tipo de intervención y celda (score baseline), devuelve el cambio esperado (ej. reducción de risk en X%). **Decaimiento**: cómo evoluciona el efecto en el tiempo (mantenimiento, degradación; fórmula con half-life o exponencial). **Estacionalidad**: factor por mes o estación (ej. más limpieza en verano). Los modelos deben estar documentados y ser testeables con valores fijos.

### Qué desarrollar

- Implementar en Python (o el lenguaje del worker): intervention_effect(intervention_type, baseline_score, params) → delta o factor; decay(t, initial_effect, half_life) → effect_at_t; seasonality(month_or_week, params) → factor. Parámetros (porcentajes, half_life, coeficientes estacionales) en YAML o en config; cargar al inicio.
- Documentar en M11 o en README: significado de cada parámetro, unidades (tiempo en semanas, efecto en 0–1), y que los resultados son **proyecciones** (what-if), no predicciones garantizadas.
- Tests con valores conocidos: ej. decay(0) = initial_effect, decay(half_life) ≈ initial_effect/2; seasonality(7) para julio con coef 1.2 → factor 1.2.

### Tests

- **Unitarios**: intervention_effect("cleanup", 0.8, config) → valor en rango esperado (ej. reducción 10–30%); mismo input → mismo output (determinismo). decay con t=0, t=half_life → valores esperados. seasonality con mes fijo → factor según config.
- Fixtures de config con parámetros fijos; assert de que la salida está dentro de rangos razonables (efecto positivo para intervención, decaimiento no negativo, etc.).

### Criterios de verificación (entregable completo)

1. Los parámetros están documentados y son configurables (archivo o env).
2. Los tests con valores conocidos producen salidas esperadas; los modelos son deterministas para el mismo input.

---

## M11.2 — Simulador: plan hipotético → proyección por pasos de tiempo; escritura scenario_results

### Descripción

El **simulador** recibe un **plan hipotético**: lista de (h3_id, intervention_type, duration_weeks). Para cada celda y cada paso de tiempo (semana 0, 1, 2, ... hasta el máximo de duración), aplica el modelo de efecto, decaimiento y estacionalidad y calcula el score/riesgo proyectado. Los resultados se escriben en la tabla **scenario_results** (scenario_id, h3_id, time_step, score_risk, score_impact, ...) y opcionalmente metadatos del escenario (scenario_id, params, created_at) en otra tabla.

### Qué desarrollar

- Función run_simulation(plan, baseline_features, params): plan = [{ h3_id, intervention_type, duration_weeks }], baseline = datos de cell_scores_current (y cell_features si aplica). Bucle por time_step (0..max_duration); para cada celda con intervención activa (time_step < duration_weeks), aplicar efecto y decaimiento; para todas las celdas aplicar estacionalidad si aplica; escribir fila en scenario_results (scenario_id, h3_id, time_step, métricas proyectadas). Generar scenario_id (UUID) al inicio.
- Writer: INSERT en scenario_results (puede ser batch); INSERT en scenario_metadata (scenario_id, plan JSON, params, created_at). Asegurar que el esquema de scenario_results está documentado en M6 o en M11.
- Manejar celdas sin intervención: proyectar con decaimiento desde baseline o mantener constante según diseño.

### Tests

- **Integración**: plan con 1 celda, 1 intervención, duración 4 semanas; baseline con score_risk=0.8 para esa celda. Ejecutar simulación; comprobar que scenario_results tiene filas para (scenario_id, h3_id, time_step) con time_step 0..4; que score_risk disminuye en time_step 0 (efecto aplicado) y que en pasos siguientes el efecto decae según el modelo. Comprobar que scenario_metadata tiene una fila con el scenario_id y el plan.
- Test con plan vacío → scenario_results solo con baseline o sin filas según diseño; no excepción.

### Criterios de verificación (entregable completo)

1. La tabla scenario_results existe y tiene la estructura esperada (scenario_id, h3_id, time_step, columnas de scores/métricas).
2. Una simulación con plan y baseline de prueba escribe filas correctas y los metadatos del escenario se guardan.

---

## M11.3 — API: endpoint solicitar simulación (job) y consultar resultado por job_id

### Descripción

La **API** (M1) debe exponer: 1) **POST** para solicitar una simulación (body: plan, opcional baseline_ref o usar actual); la API crea job_id, guarda estado "pending", publica mensaje a SQS (scenario-jobs o similar) con job_id y plan, devuelve { job_id }. 2) **GET** para consultar estado y resultado: GET /v1/scenarios/jobs/:id devuelve status (pending | completed | failed) y, si completed, scenario_id y enlace a resultados (o el resultado embebido). El worker M11 consume la cola, ejecuta la simulación, guarda en scenario_results y actualiza el job a "completed" con scenario_id.

### Qué desarrollar

- En la API: POST /v1/scenarios (o /v1/simulations) con body { plan: [{ h3_id, intervention_type, duration_weeks }] }. Crear registro en BD (scenario_jobs: job_id, status, scenario_id nullable, created_at); publicar a SQS con { job_id, plan }; responder 202 { job_id }.
- GET /v1/scenarios/jobs/:id: leer de BD; si status completed, incluir scenario_id y opcionalmente URL o resumen de scenario_results (número de celdas, pasos); si pending, 200 con status "pending".
- Worker M11: consumir mensaje, ejecutar run_simulation, escribir en scenario_results y scenario_metadata; actualizar scenario_jobs set status='completed', scenario_id=... where job_id=... Si falla, status='failed'.
- Documentar en OpenAPI los endpoints y el formato del plan.

### Tests

- POST /v1/scenarios con plan válido → 202 y body con job_id; comprobar que se publicó mensaje a SQS y que hay fila en scenario_jobs con status pending.
- Worker procesa el mensaje; GET /v1/scenarios/jobs/:id → 200 con status "completed" y scenario_id; opcionalmente GET que devuelva los resultados (filas de scenario_results) o un resumen.
- GET con job_id inexistente → 404. GET con job aún pending → 200 con status "pending".

### Criterios de verificación (entregable completo)

1. El contrato de la API (POST y GET) está documentado en OpenAPI.
2. Los tests de integración verifican que POST crea el job, el worker completa y GET devuelve estado y resultado cuando está listo.

---

## M11.4 — Documentación de limitaciones (what-if, no predicción garantizada)

### Descripción

Los resultados del simulador son **proyecciones** basadas en modelos simplificados (efecto, decaimiento, estacionalidad); no son predicciones garantizadas ni sustituyen análisis más profundos. Debe quedar **documentado** en el código, en M11 y opcionalmente en la UI que los resultados son "what-if" y que las limitaciones (incertidumbre, datos de entrada, hipótesis del modelo) deben tenerse en cuenta al tomar decisiones.

### Qué desarrollar

- En docs/modulos/M11-scenario-simulator.md (o en README del repo del simulador): sección **Limitaciones** que indique que los resultados son proyecciones what-if, que dependen de los modelos y parámetros configurados, y que no constituyen predicción ni compromiso de resultados. Mencionar que la UI o los reportes pueden mostrar una advertencia al usuario.
- En comentarios del código (función run_simulation o equivalente): breve nota de que la salida es proyectada y no garantizada.
- Opcional: en la respuesta de la API (GET resultado del escenario) incluir un campo disclaimer o warning con texto fijo para que la UI lo muestre.

### Tests

- No hay tests automatizados. **Revisión**: el documento existe y un revisor puede verificar que las limitaciones están claramente expresadas y que el equipo de producto/UI puede usar el texto para advertir al usuario.

### Criterios de verificación (entregable completo)

1. Existe documentación (o comentarios) que explica que los resultados son what-if y no predicciones garantizadas.
2. La UI o los reportes pueden (o deben) mostrar una advertencia al usuario basada en esta documentación.
