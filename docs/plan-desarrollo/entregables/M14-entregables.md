# M14. ONDA / Notary Connector — Entregables (descripción extensa)

El conector **ONDA** consume la cola **notary-jobs**, calcula **evidence_hash** del pack cuando aplica, llama al sistema **ONDA** (API o blockchain) y persiste **onda_id**, **tx_hash**, **timestamp** y **evidence_hash** en RDS para trazabilidad. Incluye reintentos, DLQ y documentación del contrato ONDA.

Referencia: [../../modulos/M14-onda-notary-connector.md](../../modulos/M14-onda-notary-connector.md).

---

## M14.1 — Lambda consumidora SQS notary-jobs; tipos cleanup_verified, campaign_closed, report_emitted

### Descripción

La **Lambda** se invoca con mensajes de la cola **notary-jobs**. Cada mensaje tiene un **tipo** (cleanup_verified, campaign_closed, report_emitted) y una **referencia** (event_id, campaign_id, report_id, ruta S3 del pack). El handler debe **despachar** por tipo y preparar el **payload** que el sistema ONDA espera (según contrato documentado): evidence_hash, metadatos, referencia interna.

### Qué desarrollar

- Handler que recibe Records de SQS; parsear body (type, event_id | campaign_id | report_id, s3_path opcional). Según type: llamar a lógica específica (prepare_cleanup_payload, prepare_campaign_payload, prepare_report_payload) que construya el objeto que ONDA acepta (evidencia, hash, identificadores). Si ONDA requiere evidence_hash del contenido del pack: descargar desde S3 (si s3_path está en el mensaje), calcular SHA-256, incluir en payload. Llamar al **cliente ONDA** (HTTP o SDK) con el payload; recibir respuesta (onda_id, tx_hash, timestamp). Persistir en RDS (tabla notary_records). Si la llamada falla, lanzar excepción para que SQS reintente; tras N reintentos el mensaje irá a DLQ.
- Documentar en código y en M14 el **contrato** con ONDA: endpoints, formato de request/response, tipos de notarización soportados. Si ONDA no existe aún, implementar **mock** que devuelva ids de prueba y permita desarrollar y testear sin el sistema real.

### Tests

- **Unitario o integración**: mensaje con type "report_emitted" y report_id, s3_path; mock del cliente ONDA que devuelve { onda_id: "o1", tx_hash: "0x...", timestamp: "..." }; invocar handler; comprobar que se llamó al cliente con payload que contiene evidence_hash (o referencia al report) y que se insertó una fila en notary_records con onda_id, tx_hash, timestamp, evidence_hash, report_id. Repetir para type "campaign_closed" y "cleanup_verified" si están implementados.
- Test que el payload enviado a ONDA cumple el formato documentado (keys esperadas, tipos).

### Criterios de verificación (entregable completo)

1. El handler procesa mensajes por tipo (cleanup_verified, campaign_closed, report_emitted) y construye el payload según el contrato.
2. Los tests (con mock de ONDA) verifican que el payload es correcto y que se persiste la respuesta en notary_records.

---

## M14.2 — Cálculo evidence_hash; persistencia onda_id, tx_hash, timestamp, evidence_hash en RDS

### Descripción

El **evidence_hash** debe calcularse de forma determinista sobre el contenido del evidence pack (o del payload que se notariza): por ejemplo SHA-256 del manifest.json más los hashes de los archivos referenciados, o SHA-256 del archivo ZIP del pack. Ese hash se envía a ONDA y se guarda en **RDS** junto con **onda_id**, **tx_hash** y **timestamp** devueltos por ONDA, para **trazabilidad** y auditoría.

### Qué desarrollar

- Función **compute_evidence_hash**: si el mensaje incluye s3_path, listar y descargar los objetos del pack (o solo el manifest); calcular hash según el algoritmo acordado (ej. hash del manifest serializado, o concatenación de hashes de archivos). Devolver string hex (SHA-256). Documentar el algoritmo para que sea reproducible.
- Tabla **notary_records**: (id, type, reference_id [event_id/campaign_id/report_id], evidence_hash, onda_id, tx_hash, notarized_at, created_at). Migración que cree la tabla. Tras recibir respuesta de ONDA, INSERT en notary_records con todos los campos.
- Asegurar que reference_id permite enlazar con la entidad de origen (intervention, campaign, report) para que la API o los reportes puedan mostrar "Notarizado en ONDA: onda_id".

### Tests

- **Integración**: mock de ONDA que devuelve onda_id, tx_hash, timestamp; ejecutar handler con mensaje de report_emitted y s3_path de un pack de prueba (objeto en S3 de test con contenido conocido). Comprobar que en notary_records hay una fila con evidence_hash no nulo, onda_id y tx_hash iguales a los del mock, reference_id = report_id del mensaje.
- Test de cálculo de hash: contenido fijo → evidence_hash siempre igual (determinismo); dos packs con mismo contenido → mismo hash.

### Criterios de verificación (entregable completo)

1. La tabla notary_records existe y se actualiza con evidence_hash, onda_id, tx_hash y timestamp por cada notarización exitosa.
2. Un test con mock de ONDA verifica que los campos se persisten correctamente y que reference_id enlaza con el report/campaign/event.

---

## M14.3 — Reintentos y DLQ si ONDA no disponible; documentación contrato ONDA

### Descripción

Si el sistema **ONDA** no está disponible (timeout, 5xx), la Lambda debe **fallar** para que SQS **reintente** el mensaje. Tras el número configurado de reintentos (ej. 3), el mensaje debe ir a la **DLQ**. Debe existir **documentación** del **contrato** con ONDA (endpoints, formato de request/response, códigos de error) y un **runbook** o nota sobre qué hacer cuando hay mensajes en la DLQ (revisar logs, reintentar manualmente cuando ONDA vuelva).

### Qué desarrollar

- Configurar la cola notary-jobs con **redrive policy** a una DLQ (maxReceiveCount ej. 3). La Lambda no debe capturar excepciones de red/ONDA de forma genérica y devolver éxito; debe propagar la excepción para que el mensaje no se elimine de la cola y cuente para reintentos.
- Documentar en M14 (o en docs/onda-contract.md): URL base de ONDA, endpoint de notarización, body esperado (JSON con evidence_hash, type, reference_id, etc.), respuesta exitosa (onda_id, tx_hash, timestamp), códigos de error y su significado. Incluir que en caso de DLQ se debe revisar el motivo (ONDA caído, payload inválido) y actuar en consecuencia.
- Opcional: alarmas M15 cuando la DLQ de notary-jobs tenga mensajes; runbook que indique verificar ONDA y logs de la Lambda.

### Tests

- **Test de fallo**: mock del cliente ONDA que lanza excepción (ConnectionError o 503); invocar handler; comprobar que la excepción se propaga (el handler no devuelve éxito). En un test con cola real (o simulación), enviar mensaje y hacer que la Lambda falle; tras N invocaciones el mensaje debe estar en la DLQ (verificación manual o en entorno de staging).
- Revisión de documentación: el contrato ONDA está descrito y un desarrollador puede implementar un cliente compatible solo con la doc.

### Criterios de verificación (entregable completo)

1. El comportamiento de reintentos y DLQ está documentado; la Lambda propaga fallos de ONDA para que SQS reintente.
2. Existe documentación del contrato con ONDA (request/response, errores) y recomendaciones para cuando hay mensajes en la DLQ.

---

## M14.4 — Publicación notary-jobs desde M7, M12, M13 según diseño

### Descripción

Los mensajes a **notary-jobs** deben ser publicados desde los puntos acordados: **M7** (cuando un cleanup está verificado, si aplica), **M12** (al cerrar una campaña), **M13** (al completar un evidence pack de reporte). La **documentación** y el **código** deben reflejar dónde se publica y con qué **payload** para que el handler M14 pueda procesar correctamente.

### Qué desarrollar

- En M7: si existe flujo de "cleanup verificado" (por QC o por revisión humana), añadir publicación a notary-jobs con type "cleanup_verified", event_id y referencia a evidencia (ruta S3 o hash). Documentar en M7 y M14.
- En M12: ya cubierto en M12.3 (al cerrar campaña, publicar a notary-jobs con type "campaign_closed", campaign_id). Verificar que el payload incluye los campos que M14 espera.
- En M13: ya cubierto en M13.5 (al completar report, publicar con type "report_emitted", report_id, s3_path). Verificar consistencia del payload con M14.
- Crear una tabla o doc que liste: tipo de mensaje, publicador (M7/M12/M13), campos del body (type, reference_id, s3_path, etc.) y quién consume (M14). Revisar que en cada publicador el body sea el mismo que el handler M14 parsea.

### Tests

- **Revisión de código**: grep o inspección de que en M12 hay sendMessage a notary-jobs en el flujo de cierre de campaña; en M13 hay sendMessage cuando NOTARY_ON_REPORT_COMPLETE está activo. Opcional: test de integración E2E (cerrar campaña → mensaje en notary-jobs → Lambda M14 procesa y persiste).
- Documentación: el doc de M14 lista los publicadores y el formato de mensaje por tipo; el doc de M12 y M13 enlaza o describe la publicación a notary-jobs.

### Criterios de verificación (entregable completo)

1. Los puntos de publicación (M7 si aplica, M12, M13) están implementados y documentados.
2. El payload enviado por cada publicador es consistente con lo que el handler M14 espera (verificado por doc o test).

---

## M14.5 — Tests con mock de ONDA

### Descripción

La **suite de tests** del conector ONDA debe usar un **mock** del sistema ONDA (cliente que devuelve respuesta exitosa o errores controlados) para no depender de un servicio externo real. Los tests deben cubrir: notarización exitosa (mock devuelve ids), persistencia en RDS, y opcionalmente fallo del mock (excepción) para verificar que la Lambda no silencia errores.

### Qué desarrollar

- **Mock del cliente ONDA**: clase o función que implemente la misma interfaz que el cliente real (notarize(payload) → { onda_id, tx_hash, timestamp }) y que en test devuelva valores fijos. Opcional: mock que lanza excepción si payload.type == "invalid" para probar manejo de errores.
- Tests: 1) Handler con mensaje válido y mock que devuelve éxito → no excepción, fila en notary_records con los valores del mock. 2) Handler con mock que lanza → excepción propagada (test que espera excepción). 3) Test de idempotencia si aplica (mismo reference_id no duplicar notary_record; opcional).
- Configurar la Lambda en test para usar el mock (inyección de dependencia o variable de entorno ONDA_MOCK=true que use cliente mock).

### Tests

- Test con mock exitoso: mensaje report_emitted → handler ejecuta → assert de que se llamó al mock con payload correcto y de que notary_records tiene una fila con onda_id del mock.
- Test con mock que falla: mock lanza ConnectionError → handler propaga la excepción (assert raises o que el return de la Lambda indica fallo para SQS).
- Suite en CI: todos los tests del conector ONDA pasan sin necesidad de servicio ONDA real.

### Criterios de verificación (entregable completo)

1. El mock del cliente ONDA permite ejecutar los tests sin servicio real y devuelve respuesta coherente.
2. La suite de tests del conector pasa en CI (éxito y propagación de error verificados).
