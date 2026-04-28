# M10. Prioritization & Portfolio Builder — Entregables (descripción extensa)

El módulo responde "¿dónde actuar primero?" con **rankings** (v1) y **portafolios** con restricciones (v2). Se dispara por schedule diario, por cambios en features o por **request API** (usuario pide un plan); persiste resultados en PostGIS para que la API los sirva a la UI.

Referencia: [../../modulos/M10-prioritization-portfolio.md](../../modulos/M10-prioritization-portfolio.md).

---

## M10.1 — Ranking v1: lectura cell_scores_current, pesos, ordenación; persistencia top celdas/regiones

### Descripción

**Ranking v1** consiste en leer **cell_scores_current** (y opcionalmente cell_features para filtros), aplicar **pesos** por dimensión (risk, impact, priority, coverage), **ordenar** por score combinado y **persistir** el resultado: tablas o vistas con **top celdas** y **top regiones** (agregado por región administrativa). La API (M1) leerá estas tablas para servir GET /v1/rankings.

### Qué desarrollar

- Leer desde PostGIS cell_scores_current (y opcionalmente join con cells para región). Aplicar fórmula de ranking: score_combined = w1*score_risk + w2*score_impact + ... (pesos configurables). Ordenar DESC por score_combined, limitar a N (ej. 1000 celdas).
- Agregar por región: GROUP BY region, SUM o AVG de scores, ordenar regiones por score agregado; guardar top regiones.
- Persistir en tablas (ej. rankings_cells, rankings_regions) con columnas: h3_id o region_id, score_combined, rank, snapshot_date (para saber cuándo se calculó). Usar UPSERT o reemplazar la tabla en cada ejecución según diseño.
- Documentar pesos por defecto y cómo la API expone estos datos (endpoint y formato).

### Tests

- **Integración**: insertar en cell_scores_current filas de prueba para 10 celdas con scores conocidos; ejecutar el job de ranking; comprobar que la tabla rankings_cells (o equivalente) tiene las filas ordenadas correctamente y que el score_combined coincide con la fórmula. Comprobar que rankings_regions tiene una fila por región con agregado correcto.
- Test que la API (M1) pueda leer el ranking (mock de BD con datos del worker o integración real) y devuelva 200 con estructura esperada.

### Criterios de verificación (entregable completo)

1. La tabla (o view) de rankings se actualiza con top celdas y top regiones en el formato esperado.
2. La API puede leer y servir estos datos (verificado con test de M1 o test de integración M10+M1).

---

## M10.2 — Portfolio v2: optimización con constraints (presupuesto, región, tipo); solver

### Descripción

**Portfolio v2** selecciona un **conjunto de celdas** y **tipo de intervención** por celda maximizando impacto (o cobertura) sujeto a **restricciones**: presupuesto total, solo celdas de ciertas regiones, solo ciertos tipos de intervención. Se modela como problema de optimización (programación lineal o entera) y se resuelve con un **solver** (PuLP, OR-Tools, etc.). La salida es una lista de (h3_id, intervention_type, budget_allocated) que la API puede devolver cuando el usuario pide "armar un plan".

### Qué desarrollar

- Definir el modelo: variables (x_h3_t = 1 si se elige celda h3 con tipo t), función objetivo (maximizar impacto o cobertura), restricciones: suma de costes ≤ presupuesto; solo celdas en regiones permitidas; solo tipos permitidos. Coste e impacto por (h3, tipo) pueden venir de tablas o de fórmulas (coste por tipo, impacto por tipo y score de la celda).
- Integrar solver (PuLP con solver CBC o OR-Tools); resolver y extraer la solución (lista de (h3_id, tipo, presupuesto)).
- Persistir en tabla portfolio_plans (plan_id, tenant_id, params JSON, result JSON o filas en portfolio_plan_cells); asociar a job_id si el flujo es request API → SQS → worker → guardar por job_id.
- Documentar restricciones y significado de la función objetivo; opcional: documentar límites (máximo celdas, tiempo de resolución).

### Tests

- **Unitario**: modelo con datos pequeños (5 celdas, 2 tipos, presupuesto 100); solución debe cumplir: suma de costes ≤ 100, solo celdas y tipos permitidos; assert de que el resultado tiene la estructura esperada (lista de asignaciones).
- **Constraints**: test con presupuesto insuficiente → solución vacía o mensaje "no factible"; test con región que no tiene celdas → solución vacía o solo celdas de otras regiones si se permiten.
- Test que verifica que el resultado respeta todas las restricciones (suma coste, regiones, tipos) con asserts programáticos.

### Criterios de verificación (entregable completo)

1. El solver está integrado y produce una solución factible cuando hay datos y presupuesto suficiente.
2. Los tests verifican que el resultado cumple presupuesto y filtros de región y tipo.

---

## M10.3 — Cola SQS prioritization-jobs; worker consume y persiste resultado

### Descripción

Cuando el usuario pide un **plan** desde la UI, la API (M1) publica un mensaje a la cola **prioritization-jobs** con parámetros (presupuesto, regiones, tipos). El **worker** M10 consume el mensaje, ejecuta el ranking y/o el portfolio (v2), persiste el resultado en PostGIS (y opcionalmente lo asocia a un job_id) y la API puede devolver el resultado cuando el cliente consulta GET /v1/prioritization/jobs/:id (o similar). El flujo debe estar documentado y ser probado de extremo a extremo.

### Qué desarrollar

- Definir formato del mensaje SQS: { job_id, params: { budget, regions[], intervention_types[] }, type: "ranking" | "portfolio" }. La API al recibir la petición del usuario crea job_id, guarda en BD estado "pending", publica mensaje a SQS con job_id y params, devuelve job_id al cliente.
- Worker: al consumir el mensaje, lee job_id y params; ejecuta ranking (v1) y/o portfolio (v2) según type; guarda el resultado en tabla (portfolio_plans o job_results con job_id); actualiza estado del job a "completed" (en BD que la API consulta). Si falla, actualizar a "failed" y opcionalmente notificar.
- API: endpoint GET /v1/prioritization/jobs/:id que devuelve estado y, si completed, el resultado (lista de celdas, portafolio). Documentar en OpenAPI.

### Tests

- **Integración**: la API publica un job (POST o interno) con params; el worker procesa el mensaje; la API consulta GET por job_id y recibe estado "completed" y resultado con lista de celdas/portafolio. Test con job_id inexistente → 404. Test con job aún pending → 200 con status "pending" y sin resultado.
- Opcional: test E2E desde la API (publicar job, esperar procesamiento con polling o timeout corto, consultar resultado).

### Criterios de verificación (entregable completo)

1. El flujo completo (API → SQS → worker → persistencia → API devuelve resultado) está documentado y funciona.
2. Un test de integración verifica que el estado del job es consultable y que cuando está completed el resultado está disponible.

---

## M10.4 — EventBridge job diario para rankings globales

### Descripción

Además del flujo on-demand (usuario pide plan), los **rankings globales** (top celdas y top regiones) deben actualizarse **diariamente** por **schedule** (EventBridge). Así la API siempre tiene un ranking reciente para mostrar sin tener que disparar el worker en cada petición. La regla EventBridge invoca la Lambda (o un job) que ejecuta solo el ranking v1 (lectura de cell_scores_current, ordenación, persistencia) sin parámetros de presupuesto/región del usuario.

### Qué desarrollar

- Crear regla EventBridge (cron, ej. 0 3 * * ? para 03:00 UTC) con target la Lambda de prioritization (o un entrypoint que solo ejecute ranking v1). El payload del evento puede ser vacío o { "type": "daily_ranking" }.
- La Lambda debe detectar el tipo de ejecución (schedule vs mensaje SQS con job_id) y en caso schedule: ejecutar ranking v1 para todas las celdas (o todas las regiones permitidas), escribir en rankings_cells y rankings_regions, y salir sin esperar job_id.
- Documentar en README o en M10 la hora del schedule y que los rankings mostrados en la API corresponden a la última ejecución diaria.

### Tests

- **Verificación**: en entorno de prueba, comprobar que la regla EventBridge existe y está habilitada (IaC o consola). Opcional: invocar la Lambda manualmente con evento que simule EventBridge (event source "aws.events") y verificar que al finalizar las tablas rankings_* tienen datos actualizados (o al menos que la Lambda no falla).
- No es obligatorio tener test automatizado del cron; puede ser verificación manual o en staging.

### Criterios de verificación (entregable completo)

1. La regla EventBridge (o equivalente) está definida en IaC y documentada.
2. Al menos una ejecución exitosa del job diario (manual o por schedule) actualiza las tablas de rankings.

---

## M10.5 — Tests con datos reducidos y comprobación de constraints

### Descripción

La suite de tests del módulo debe usar **datos reducidos** (pocas celdas, presupuesto pequeño) para que los tests sean rápidos y deterministas. Debe incluir **comprobación explícita de constraints**: que el portafolio devuelto respeta el presupuesto, que solo incluye regiones permitidas y tipos permitidos, y casos donde **no hay solución factible** (presupuesto 0 o restricciones incompatibles).

### Qué desarrollar

- Fixtures: cell_scores_current con 5–10 celdas, algunas en región "R1" y otras en "R2"; costes e impactos por tipo definidos en config o en fixtures.
- Tests: 1) Presupuesto suficiente → solución no vacía; assert de que suma de costes ≤ presupuesto. 2) Presupuesto 0 o muy bajo → solución vacía o status "infeasible". 3) regions = ["R1"] → todas las celdas del resultado pertenecen a R1. 4) intervention_types = ["type_A"] → todas las asignaciones son type_A. 5) Combinación de constraints; assert de que no se viola ninguna.
- Ejecutar en CI; suite estable y rápida (< 1 min si es posible).

### Tests

- Test de factibilidad: params con presupuesto suficiente → resultado con al menos una celda; suma coste ≤ presupuesto.
- Test infactible: presupuesto 0 o regiones sin celdas → resultado vacío o status apropiado.
- Test de constraints: después de resolver, iterar el resultado y assert de que cada (h3_id, tipo) está en regiones permitidas y en tipos permitidos; suma coste ≤ presupuesto.
- Todos los tests pasan en CI.

### Criterios de verificación (entregable completo)

1. Hay casos de test con y sin solución factible.
2. Los asserts verifican explícitamente que el resultado cumple presupuesto, regiones y tipos; la suite pasa en CI.
