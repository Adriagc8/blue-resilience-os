# M13. Reporting & Evidence Packs — Entregables (descripción extensa)

El módulo de reporting **genera reportes** y **evidence packs** de forma asíncrona: la API publica jobs a SQS, una **Lambda** consume, lee datos de PostGIS y S3, genera los archivos y el **manifest** (hashes, versiones de modelos), escribe en S3 **evidence/** y **exports/** y actualiza metadatos en BD. Opcionalmente publica a **notary-jobs** (M14) al completar.

Referencia: [../../modulos/M13-reporting-evidence-packs.md](../../modulos/M13-reporting-evidence-packs.md).

---

## M13.1 — Lambda consumidora SQS report-jobs; parámetros tipo, región, campaña, fechas

### Descripción

La **Lambda** de reporting se dispara con mensajes de la cola **report-jobs**. Cada mensaje debe contener **report_id**, **tipo** de reporte (nacional/regional, before_after_campaign, intervention_traceability), **parámetros** (region_id, campaign_id, date_from, date_to, tenant_id). El handler debe parsear el mensaje, cargar los **datos** necesarios desde PostGIS (y S3 si aplica) según el tipo y delegar a la lógica de generación correspondiente.

### Qué desarrollar

- Handler que recibe evento SQS (Records); por cada record, parsear body JSON (report_id, type, params). Validar que type es uno de los soportados y que params incluye los campos necesarios (tenant_id, y según tipo: region, campaign_id, fechas). Actualizar en BD el estado del report a "processing" (opcional).
- Módulo **load_data** o similar: para cada tipo de reporte, ejecutar las queries a PostGIS (y lecturas S3) necesarias (celdas, scores, campañas, intervenciones, evidencias). Devolver estructuras de datos (dicts, DataFrames) que el generador del reporte consuma. Documentar qué datos se cargan por tipo.
- Manejar errores: si la carga falla, actualizar estado a "failed", registrar error y no escribir en S3; opcionalmente notificar o reencolar con DLQ.

### Tests

- **Unitario o integración**: invocar el handler con un mensaje de prueba { report_id: "r1", type: "national_regional", params: { tenant_id: "t1", region_id: "R1" } }; mock de Postgres que devuelve filas; comprobar que el handler no lanza y que se llama a la función de generación con los datos cargados (o que los datos cargados tienen la estructura esperada). Mensaje con type desconocido → manejo de error y estado "failed".
- Test con BD de test: insertar datos mínimos (una campaña, intervenciones, scores); mensaje con report_id y params; ejecutar handler; comprobar que se ejecutan las queries correctas (log o spy de la capa de datos).

### Criterios de verificación (entregable completo)

1. El handler procesa mensajes con report_id, type y params y ejecuta sin error con datos válidos.
2. Los datos cargados para cada tipo de reporte son los correctos (verificado con test o documentación).

---

## M13.2 — Tipos de reporte: nacional/regional, before/after campaña, trazabilidad intervención

### Descripción

Cada **tipo de reporte** tiene una plantilla o lógica de generación que produce documentos o bundles. **Nacional/regional**: agregados por región (KPIs, scores medios, número de intervenciones). **Before/after campaña**: comparativa de métricas (scores, volumen de cleanup) antes y después del periodo de la campaña en las celdas afectadas. **Trazabilidad por intervención**: lista de intervenciones con evidencia (refs a fotos, datos, hashes) y resultados. La salida puede ser JSON, CSV, PDF o un bundle ZIP; debe estar **documentada** y ser **verificable** con datos de prueba.

### Qué desarrollar

- Implementar para cada tipo un módulo o función: generate_national_regional(data), generate_before_after_campaign(data), generate_intervention_traceability(data). Entrada: estructuras de datos cargadas (M13.1). Salida: archivos en memoria (bytes o paths temporales) y metadatos (lista de archivos, secciones). Formato: según diseño (JSON por sección, CSV de KPIs, PDF generado con plantilla). Incluir en la salida los datos mínimos acordados (lista de KPIs, tablas, referencias a datasets).
- Tests con **datos de prueba** (fixtures): para cada tipo, un dataset mínimo (una región con scores, una campaña con dos intervenciones, fechas); ejecutar el generador; comprobar que la salida contiene las secciones o campos esperados (ej. "national_regional debe incluir kpis por región", "before_after debe incluir score_before y score_after").
- Documentar en M13 el contenido mínimo de cada tipo de reporte (secciones, campos) para que QA y product puedan validar.

### Tests

- Para cada tipo: fixture de datos → generar reporte → assert de que el resultado (JSON/CSV/PDF) contiene al menos los elementos documentados (claves en JSON, columnas en CSV, o texto/estructura en PDF). Un test que verifique que no hay excepción y que el tamaño o estructura es razonable.
- Suite en CI; todos los generadores pasan con sus fixtures.

### Criterios de verificación (entregable completo)

1. Cada tipo de reporte está implementado y produce una salida con la estructura acordada.
2. Los tests con datos de prueba verifican el contenido mínimo (secciones/campos) por tipo.

---

## M13.3 — Evidence pack: refs datasets (S3), outputs, hashes, versiones modelos; manifest JSON; S3 evidence/ y exports/

### Descripción

El **evidence pack** es un conjunto de archivos que permite **auditoría** y **reproducibilidad**: referencias a **datasets** usados (rutas S3), **outputs** (tablas, mapas, reportes generados), **hashes** (SHA-256) de cada archivo y **versión de modelos** (Impact Engine, etc.) usados. Se genera un **manifest.json** con esta información y se sube todo a S3 en **evidence/** (pack completo) y a **exports/** (copia para descarga con TTL). La estructura debe estar documentada y los hashes deben ser **verificables** (recalcular hash del archivo y comparar con el manifest).

### Qué desarrollar

- Después de generar los archivos del reporte, construir **manifest**: { "version": "1.0", "report_id": "...", "generated_at": "ISO8601", "datasets": [ { "path": "s3://...", "hash": "sha256:..." } ], "outputs": [ { "file": "report.json", "hash": "sha256:..." }, ... ], "model_versions": { "impact_engine": "v1.0", ... } }. Calcular hash de cada archivo de salida (SHA-256) antes de subir; incluir rutas S3 de los datasets que se usaron (si están en el bucket del proyecto).
- Escribir en S3: subir cada archivo del reporte y el manifest a **evidence/** (ruta ej. evidence/{tenant_id}/{report_id}/) y copiar o enlazar en **exports/** (exports/{tenant_id}/{report_id}/) para que la API genere URL firmada de descarga. Convención de nombres documentada en M5.
- Documentar en M13 la estructura del manifest y el proceso de verificación (herramienta o script que lea el manifest, descargue los archivos y compruebe hashes).

### Tests

- **Integración**: generar un reporte completo (un tipo) con datos de prueba; comprobar que en S3 existen los archivos en evidence/ y exports/ (paths esperados); leer manifest.json y comprobar que tiene las claves datasets, outputs, model_versions. Para un archivo de output, recalcular SHA-256 y comparar con el valor en manifest → deben coincidir.
- Test automatizado que descargue el manifest, liste los outputs y verifique al menos un hash (el de un archivo conocido).
- Suite en CI; el test de generación + subida + verificación de hash pasa.

### Criterios de verificación (entregable completo)

1. La estructura del pack y del manifest está documentada; el manifest incluye refs a datasets, outputs con hashes y versiones de modelos.
2. Un test verifica que el hash de al menos un archivo del pack coincide con el valor en el manifest.

---

## M13.4 — Metadatos en BD: report_id, estado, ruta S3; API lista y genera URL firmada

### Descripción

Cada reporte debe tener un **registro en BD** (tabla reports o equivalente) con report_id, tenant_id, type, status (pending | processing | completed | failed), s3_path (ruta del pack en evidence/ o exports/), created_at, completed_at. La **API** (M1) usa esta tabla para **listar** reportes (GET /v1/reporting filtrado por tenant) y para **generar URL firmada** de descarga cuando status es completed (GET /v1/reporting/:id/download devuelve la URL con expiración).

### Qué desarrollar

- Al completar la Lambda: UPDATE reports SET status = 'completed', s3_path = 'evidence/tenant/report_id/', completed_at = NOW() WHERE report_id = $1. Si falla: status = 'failed', opcional error_message.
- En la API: GET /v1/reporting → SELECT * FROM reports WHERE tenant_id = $1 ORDER BY created_at DESC; respuesta con report_id, type, status, created_at, completed_at. GET /v1/reporting/:id/download: si status != 'completed' → 409 o 404; si completed, generar URL firmada con S3 getSignedUrl (GetObject, expiresIn 900 o configurable), devolver { url } o redirect. Asegurar que el rol de la API tiene permiso s3:GetObject en el bucket y prefijo exports/ (o evidence/).
- Documentar en OpenAPI el contrato de list y download.

### Tests

- **Integración**: simular report completado (INSERT o UPDATE en reports con status completed y s3_path válido); GET /v1/reporting → 200 con lista que incluye ese report. GET /v1/reporting/:id/download → 200 con body que contiene url (o 302 redirect); la URL debe ser válida (contiene signature y expiry en el futuro). GET download para report con status pending → 409 o 404 según diseño. Listado solo devuelve reportes del tenant del JWT.
- Test con S3 real o con mock: subir un objeto en exports/tenant/report_id/file.json; generar URL firmada con el rol de la API; verificar que una petición GET a esa URL devuelve el objeto (o que la URL tiene el formato esperado).

### Criterios de verificación (entregable completo)

1. Cuando el report está completed, el registro en BD tiene status y s3_path actualizados.
2. La API lista reportes del tenant y devuelve una URL firmada válida para descarga cuando status es completed.

---

## M13.5 — Publicación a notary-jobs (M14) al completar si habilitado

### Descripción

Cuando un **evidence pack** se ha generado y subido correctamente, el sistema puede enviar un mensaje a la cola **notary-jobs** (M14) para que la evidencia sea **notarizada** en ONDA. Este comportamiento debe ser **configurable** (variable de entorno o config: NOTARY_ON_REPORT_COMPLETE = true/false) para poder activarlo cuando ONDA esté disponible. El mensaje debe incluir report_id, tipo (report_emitted), ruta S3 del pack (o evidence_hash si se precalcula).

### Qué desarrollar

- Al finalizar la Lambda de reporting (después de escribir en S3 y actualizar BD): si config NOTARY_ON_REPORT_COMPLETE es true, construir mensaje { type: "report_emitted", report_id, s3_path o evidence_pack_path, tenant_id } y publicar a la cola notary-jobs. Usar cliente SQS con permisos para esa cola. Si la publicación falla, log y opcionalmente no fallar el job de report (el report ya está completo; notaría puede reintentarse por otro medio).
- Documentar en M13 y M14 el formato del mensaje y que M14 espera type "report_emitted" con report_id y referencia al pack.
- Tests con mock de SQS: al completar un report con config habilitada, verificar que se llama a sendMessage con body que contiene report_id y type "report_emitted".

### Tests

- **Integración o unitario**: con config NOTARY_ON_REPORT_COMPLETE=true, ejecutar el flujo de completado de report (o invocar la función que publica); comprobar que se envió un mensaje a notary-jobs (mock o cola de test) con payload que incluye report_id y type. Con config false → no se envía mensaje.
- Test que el mensaje tenga la estructura que M14 documenta (referencia a evidence pack, report_id).

### Criterios de verificación (entregable completo)

1. La opción de publicar a notary-jobs al completar está documentada y es configurable.
2. Un test verifica que con la opción habilitada se envía el mensaje correcto a notary-jobs.

---

## M13.6 — Tests con datos de prueba y verificación hashes/estructura pack

### Descripción

La **suite de tests** del módulo de reporting debe incluir **datos de prueba** (fixtures de PostGIS y opcionalmente S3) que permitan generar un reporte de cada tipo y un **evidence pack** completo. Los tests deben **verificar** la **estructura** del pack (archivos esperados, manifest presente) y la **validez de los hashes** (recalcular y comparar con el manifest) de forma automatizada en CI.

### Qué desarrollar

- Fixtures: datos mínimos en BD (regiones, scores, una campaña, intervenciones) y opcionalmente archivos en S3 de prueba. Script o migración seed para cargar fixtures en BD de test.
- Test por tipo de reporte: cargar fixtures, invocar generador (o handler completo con mensaje), comprobar que se crean los archivos en un bucket de test (LocalStack o mock) y que el manifest existe y es JSON válido. Test de verificación de hashes: para cada entry en manifest.outputs, calcular hash del contenido del archivo generado y assert igual al valor en manifest.
- Ejecutar la suite en CI (con Postgres y S3 de test); todos los tests pasan y el tiempo de ejecución es aceptable (< 5 min por ejemplo).

### Tests

- Test de generación: al menos un reporte de cada tipo se genera sin excepción y produce al menos un archivo y un manifest.
- Test de hashes: leer manifest, para cada output recalcular SHA-256 del archivo generado en el test y assert manifest.outputs[i].hash === calculated_hash.
- Suite en CI: pytest o equivalente; reporte verde; no dependencias externas inestables (usar mocks o contenedores controlados).

### Criterios de verificación (entregable completo)

1. Un reporte de cada tipo se genera en test y el pack resultante tiene la estructura esperada.
2. La verificación de hashes está automatizada y pasa en CI.
