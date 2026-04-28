# M5. Raw Data Lake (S3) — Entregables (descripción extensa)

El Raw Data Lake define la **estructura de almacenamiento** en S3: prefijos raw (inmutable), curated (normalizado), evidence (packs de auditoría) y exports (descargas). Incluye IaC, políticas de bucket, lifecycle e IAM para que los workers y la API accedan de forma segura y controlada.

Referencia: [../../modulos/M05-raw-data-lake.md](../../modulos/M05-raw-data-lake.md).

---

## M5.1 — IaC: buckets o prefijos raw/, curated/, evidence/, exports/

### Descripción

La estructura del data lake debe crearse y mantenerse como **infraestructura como código** (Terraform, AWS CDK o CloudFormation). Se definen uno o más buckets (o un bucket con prefijos claros) con las carpetas lógicas: **raw/** (eventos tal cual), **curated/** (datos normalizados por ETL), **evidence/** (packs para auditoría) y **exports/** (archivos para descarga con TTL). Las políticas de bucket deben **bloquear acceso público** (Block Public Access) para cumplir seguridad y normativa.

### Qué desarrollar

- Crear módulo o stack en IaC que defina el bucket (o buckets) del data lake.
- Estructura de prefijos documentada y opcionalmente aplicada con objetos placeholder o solo convención: raw/, curated/, evidence/, exports/.
- Configurar **Block Public Access** a nivel de bucket (block_public_acls, block_public_policy, ignore_public_acls, restrict_public_buckets en true).
- Opcional: políticas de bucket que denieguen acceso no autorizado excepto desde roles de Lambda y API documentados.
- README o doc en el repo de infra que describa la estructura y cómo desplegar.

### Tests

- **Test de IaC**: ejecutar apply (o equivalente) en un entorno de prueba; comprobar que el bucket (y prefijos si se crean con recursos) existen.
- **Verificación de seguridad**: comprobar que la configuración Block Public Access está activa (inspección del recurso en IaC o consulta a la API de AWS tras apply). Un intento de acceso público anónimo al bucket debe ser denegado.

### Criterios de verificación (entregable completo)

1. Los recursos (bucket y estructura de prefijos) se crean correctamente con IaC en un entorno de prueba.
2. El bucket tiene Block Public Access habilitado y no permite acceso público anónimo.

---

## M5.2 — Versionado y cifrado (KMS) si aplica; políticas de bucket

### Descripción

Según normativa y requisitos del proyecto, el bucket puede requerir **versionado** (para raw y evidence, evitar sobrescrituras accidentales) y **cifrado** en reposo con KMS. Las políticas de bucket (bucket policy) deben restringir quién puede leer/escribir en cada prefijo (roles de Lambda de ingest, ETL, reporting; rol de la API para lectura en evidence y exports).

### Qué desarrollar

- Habilitar **versionado** en el bucket si se decide (recomendado para raw y evidence).
- Configurar **cifrado** SSE-KMS si aplica: encryption_configuration con aws:kms o clave KMS gestionada; documentar en IaC y en doc del módulo.
- Definir **bucket policy** (o IAM policies en los roles) que otorguen: 1) Lambdas de ingest/ETL: PutObject en raw/ y lectura en raw/ si aplica. 2) Lambdas ETL: PutObject en curated/, lectura en raw/. 3) Lambdas reporting: PutObject en evidence/ y exports/. 4) API (rol de la aplicación): GetObject en evidence/ y exports/ para generar URLs firmadas.
- Documentar en M05 o en el repo de infra las políticas y el uso de KMS.

### Tests

- **Revisión/checklist**: verificar en IaC que versionado y cifrado están configurados según decisión. Tras apply, comprobar en consola AWS (o CLI) que el bucket tiene versionado activo y cifrado KMS si se aplicó.
- Opcional: test de integración que, con un rol de Lambda de prueba, escriba un objeto en raw/ y otro en curated/ y verifique que la operación tiene éxito; con rol de API, genere una URL firmada para un objeto en exports/ y verifique que la URL es válida.

### Criterios de verificación (entregable completo)

1. Las opciones de versionado y cifrado están documentadas y aplicadas según la decisión del equipo/normativa.
2. Las políticas de bucket (o IAM de los roles) están documentadas y los permisos son coherentes con el uso por parte de ingest, ETL, reporting y API.

---

## M5.3 — Lifecycle por prefijo (retención, transición, expiración exports)

### Descripción

Para controlar costes y cumplir retención legal, se definen **reglas de lifecycle** por prefijo: **raw/** y **curated/** pueden tener retención larga y opcional transición a Glacier; **exports/** suele tener **expiración** tras unos días (ej. 7–30) porque son descargas temporales. **evidence/** puede tener retención fija sin transición o con transición según política.

### Qué desarrollar

- En IaC, añadir **lifecycle rules** al bucket:
  - Prefijo exports/: expirar objetos tras N días (ej. 7 o 30).
  - Prefijo raw/ (y curated/ si aplica): opcional transición a Glacier tras X días; opcional expiración de versiones antiguas tras Y años.
  - evidence/: retención según política (sin expiración o con regla documentada).
- Documentar en el doc del módulo (M05) o en README de infra los plazos elegidos y el motivo (coste, normativa).

### Tests

- **Revisión IaC**: las reglas de lifecycle están definidas en el código y son aplicables al bucket; tras apply, listar lifecycle configuration del bucket y verificar que las reglas están presentes.
- No se requiere test funcional de expiración (esperar días); la verificación es que la configuración existe y está documentada.

### Criterios de verificación (entregable completo)

1. Las reglas de lifecycle están definidas en IaC para los prefijos correspondientes.
2. La documentación del data lake describe los plazos de retención y expiración por prefijo.

---

## M5.4 — IAM: roles para Lambdas (ingest, ETL, reporting) y API (lectura exports/evidence)

### Descripción

Cada componente que accede a S3 debe hacerlo mediante un **rol IAM** con permisos mínimos necesarios. Los roles de **Lambda** (ingest, ETL, reporting) necesitan escritura (y lectura donde aplique) en los prefijos que les corresponden; el rol de la **API** necesita solo **lectura** (GetObject) en evidence/ y exports/ para generar URLs firmadas. Las políticas deben estar en IaC y ser verificables.

### Qué desarrollar

- Definir en IaC roles IAM (o usar roles existentes) para:
  - **Lambda ingest** (o el proceso que escribe raw): s3:PutObject, s3:GetObject (si lee) en raw/.
  - **Lambda ETL**: s3:GetObject en raw/, s3:PutObject en curated/ (y GetObject si lee curated).
  - **Lambda reporting**: s3:PutObject en evidence/ y exports/, s3:GetObject en los prefijos que lea (curated, raw para armar packs).
  - **API**: s3:GetObject en evidence/ y exports/ (y opcionalmente ListBucket para listar reportes si se usa listado por prefijo).
- Asociar las políticas a los roles que usan las Lambdas y la API en sus respectivos stacks o módulos.
- Documentar en M05 qué rol tiene acceso a qué prefijo.

### Tests

- **Test de permisos**: en entorno de prueba, ejecutar una Lambda de ETL (o un script con el rol de ETL) que escriba un objeto en curated/ y compruebe que PutObject tiene éxito; ejecutar la API (o un script con el rol de API) que genere una URL firmada para un objeto en exports/ y comprobar que la URL permite GetObject (o que la policy del rol incluye GetObject para ese prefijo). Alternativa: test automatizado que asuma el rol (STS) y llame a S3 con las acciones esperadas.
- Documentación: revisión de que la tabla o lista de roles y prefijos está actualizada.

### Criterios de verificación (entregable completo)

1. Los roles están definidos en IaC y tienen políticas que reflejan el uso descrito.
2. En entorno de prueba se ha verificado que el rol de Lambda puede escribir en los prefijos asignados y que el rol de API puede leer en evidence/exports (o generar URL firmada válida).

---

## M5.5 — Documentación de convención de rutas (ej. raw/events/...)

### Descripción

Para que los workers (ingest, ETL, reporting) escriban y lean en las mismas rutas, debe existir una **convención de rutas** documentada. Por ejemplo: raw/events/{year}/{month}/{day}/{event_type}/{event_id}.json para eventos en bruto; curated/{domain}/{year}/{month}/{day}/...; evidence/{tenant_id}/{report_id}/...; exports/{tenant_id}/{request_id}/.... La documentación debe incluir ejemplos y excepciones.

### Qué desarrollar

- Redactar en docs/modulos/M05-raw-data-lake.md (o en README del data lake en infra) una sección **Convención de rutas** que describa:
  - Estructura de raw/: ej. raw/events/2025/03/05/cleanup_logged/<event_id>.json.
  - Estructura de curated/: ej. curated/events/2025/03/05/ (o por dominio y fecha).
  - Estructura de evidence/: tenant_id, report_id y nombres de archivos (manifest.json, datasets refs, etc.).
  - Estructura de exports/: tenant_id, request_id o report_id y nombre del archivo descargable.
- Incluir al menos un ejemplo de ruta completa por prefijo para que los desarrolladores de M7 y M13 implementen sin ambigüedad.

### Tests

- No hay tests automatizados. **Revisión**: comprobar que el documento existe, que cada prefijo tiene al menos un ejemplo de ruta y que la convención es coherente con lo que los workers deben escribir (según M7 y M13).

### Criterios de verificación (entregable completo)

1. La documentación del data lake (M05 o README de infra) describe las rutas por prefijo.
2. Hay ejemplos de rutas completas que los equipos de M7 y M13 pueden usar como referencia.
