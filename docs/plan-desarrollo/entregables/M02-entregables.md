# M2. Auth Service — Entregables (descripción extensa)

El Auth Service gestiona **usuarios**, **tenants**, **roles** y **permisos**, y emite **tokens JWT** (RS256) y expone **JWKS** para que la API (M1) y la UI (M16) autentiquen y autoricen sin llamar al Auth en cada request. Incluye login, refresh, logout, CRUD de gestión y opcionalmente rate limiting y MFA.

Referencia: [../../modulos/M02-auth-service.md](../../modulos/M02-auth-service.md).

---

## M2.1 — Repo blue-resilience-auth con Express, TypeScript y estructura según M02

### Descripción

El servicio de autenticación debe vivir en un repositorio propio (`blue-resilience-auth`) con stack Node.js, Express y TypeScript, y una estructura de carpetas alineada con la documentación del módulo (rutas de auth y de gestión, servicios, capa de datos, crypto). Esto permite mantener responsabilidades claras y que los tests unitarios puedan mockear BD y Redis.

### Qué desarrollar

- Inicializar el repositorio `blue-resilience-auth` (o carpeta equivalente en monorepo).
- Configurar proyecto Node.js con TypeScript: `tsconfig.json`, `package.json` con dependencias (express, tipos, pg o cliente Postgres, redis, jsonwebtoken, jwks-rsa o similar, bcrypt o argon2 para hashes de contraseña).
- Crear la estructura de carpetas descrita en M02:
  - `src/index.ts` (entrada), `src/app.ts` (configuración Express, middleware).
  - `src/routes/`: auth (login, refresh, logout), users, tenants, roles (gestión admin).
  - `src/services/`: authService, userService, tenantService, jwtService.
  - `src/db/`: pool, migraciones.
  - `src/crypto/` o `src/jwt/`: generación de claves RS256, JWKS.
  - `src/middleware/`: rateLimit, errorHandler.
  - `src/config/`: env (variables de entorno).
- Configurar script de arranque (`npm run dev`, `npm run build`) y de tests (`npm test`).
- Añadir README con descripción del servicio, requisitos (Node, Postgres, Redis) y enlace a la doc del módulo.

### Tests

- **Tests unitarios de rutas** con mocks de servicios y BD:
  - Ruta POST login: con credenciales válidas mockeadas devuelve 200 y body con access_token y refresh_token; con credenciales inválidas devuelve 401.
  - Ruta POST refresh: con refresh_token válido mockeado devuelve 200 y nuevo access_token; con token inválido o expirado devuelve 401.
  - Ruta POST logout: con token válido devuelve 204 o 200 y el refresh queda invalidado en el mock.
- Los tests deben poder ejecutarse sin Postgres ni Redis reales (mocks).
- Criterio: `npm test` pasa para las rutas implementadas.

### Criterios de verificación (entregable completo)

1. El repositorio está inicializado con Express y TypeScript.
2. La estructura de carpetas coincide con la descrita en la documentación del módulo M02.
3. Los tests unitarios de las rutas de auth (login, refresh, logout) pasan con mocks.

---

## M2.2 — Modelo de datos y migraciones: usuarios, tenants, roles, refresh_tokens, auditoría

### Descripción

El Auth Service necesita persistir usuarios, tenants, roles, la relación usuario-tenant-rol, refresh tokens (para revocación) y registros de auditoría (logins exitosos/fallidos, cambios de permisos). Las migraciones deben crear las tablas con integridad referencial y permitir desplegar desde cero en cualquier entorno.

### Qué desarrollar

- Definir modelo de datos:
  - **tenants**: id, name, country_region, metadata, created_at, updated_at.
  - **users**: id, tenant_id (FK), email, password_hash, roles (array o tabla de relación), regions_allowed, datasets_allowed, active, created_at, updated_at.
  - **roles**: id, name, scopes (array o JSON), tenant_id (opcional si son globales).
  - **refresh_tokens**: id, user_id, token_hash o token_id, expires_at, revoked_at, created_at.
  - **audit_log**: id, user_id, action (login_success, login_failure, permission_change, etc.), details (JSON), ip, created_at.
- Crear migraciones (por ejemplo con node-pg-migrate, Knex, TypeORM o SQL plano) que creen las tablas en orden (tenants → roles → users → refresh_tokens → audit_log) con índices en user_id, tenant_id, token_hash y created_at donde aplique.
- Implementar en el código el acceso a estas tablas (repositorios o servicios) para login (buscar usuario por email/tenant, verificar contraseña), guardar refresh token, revocar refresh token en logout, y escribir en audit_log en login (éxito/fallo) y en cambios de permisos.

### Tests

- **Tests de integración** (con BD de prueba o contenedor):
  - Crear un tenant y un usuario (por migración seed o por API de gestión); ejecutar login con credenciales correctas y comprobar que se inserta un refresh_token y una fila en audit_log (login_success).
  - Ejecutar logout con el refresh_token devuelto y comprobar que refresh_tokens tiene revoked_at no nulo o que el token ya no es válido.
  - Intentar refresh con un refresh_token revocado y comprobar que devuelve 401.
  - Tras un cambio de permisos (actualizar regions_allowed de un usuario), comprobar que hay una fila en audit_log con action de tipo permission_change.
- Criterio: migraciones aplican sin error en un Postgres limpio; los flujos de login, refresh, logout y auditoría se comportan como se describe.

### Criterios de verificación (entregable completo)

1. Las migraciones se aplican sin error y crean todas las tablas e índices.
2. Login persiste un refresh_token y una entrada en audit_log.
3. Logout invalida el refresh_token (revocación persistida).
4. Los cambios de permisos (o de datos sensibles) quedan registrados en audit_log.

---

## M2.3 — Login, refresh, logout con JWT RS256 y JWKS público

### Descripción

El flujo de autenticación debe emitir **JWT firmados con RS256** (par de claves asimétricas) para que los consumidores (API, UI) puedan verificar la firma sin conocer el secreto. El Auth Service expone las claves públicas vía **JWKS** (endpoint estándar `/.well-known/jwks.json` o similar). Login devuelve access_token (corta duración) y refresh_token (larga duración, opaco o JWT); refresh canjea refresh_token por un nuevo access_token; logout invalida el refresh_token.

### Qué desarrollar

- **Crypto**: generar o cargar un par de claves RSA (privada para firmar, pública para JWKS). En desarrollo puede ser un par estático; en producción, rotación y almacenamiento seguro (Secrets Manager o archivos con permisos restringidos). Implementar función de firma (JWT con alg RS256) y exposición de JWKS (JSON con las claves públicas en formato JWK).
- **Login**: endpoint POST que recibe email (y tenant_id si multi-tenant), password. Verifica credenciales, genera access_token (claims: sub, tenant_id, roles, scopes, regions_allowed, datasets_allowed, exp, iat) y refresh_token, persiste el refresh_token (hash o id), escribe en audit_log y devuelve ambos tokens en el body (y opcionalmente en cookies httpOnly).
- **Refresh**: endpoint POST que recibe refresh_token. Comprueba que existe en BD y no está revocado ni expirado, genera nuevo access_token (y opcionalmente nuevo refresh_token con rotación), devuelve el access_token (y refresh si aplica).
- **Logout**: endpoint POST que recibe refresh_token (o token en cookie) y marca el refresh_token como revocado en BD.
- **JWKS**: endpoint GET `/.well-known/jwks.json` (o `/jwks`) que devuelve el JSON con las claves públicas (sin autenticación) para que M1 y M16 puedan verificar los JWT.
- Documentar en el README o en un doc los **claims** del JWT (sub, tenant_id, roles, regions_allowed, datasets_allowed, exp, iat) para que los consumidores implementen ABAC correctamente.

### Tests

- **Login**: request POST con credenciales válidas → respuesta 200, body contiene access_token y refresh_token; verificar que el access_token es un JWT válido que se puede decodificar y verificar con la clave pública del JWKS; claims deben incluir sub, tenant_id, roles (y regions_allowed, datasets_allowed si aplica).
- **Refresh**: enviar el refresh_token devuelto en login → respuesta 200 con nuevo access_token; enviar el mismo refresh_token de nuevo (si no hay rotación) debe seguir siendo válido hasta logout; enviar refresh_token revocado (tras logout) → 401.
- **JWKS**: GET al endpoint JWKS → 200, body es JSON con clave "keys" (array); usar una librería (jwks-rsa o equivalente) para obtener la clave y verificar la firma del access_token emitido en login.
- **Logout**: después de logout, refresh con ese refresh_token → 401.
- Tests pueden ser de integración (servidor levantado, BD de test) o con mocks del repositorio de tokens.

### Criterios de verificación (entregable completo)

1. Login devuelve 200 con access_token y refresh_token en el body (o según diseño).
2. Refresh con un refresh_token válido devuelve 200 con un nuevo access_token.
3. El endpoint JWKS devuelve JSON con claves públicas y el JWT emitido en login verifica correctamente con esa clave.
4. Tras logout, el refresh_token no puede usarse para obtener un nuevo access_token (401).

---

## M2.4 — Endpoints admin: CRUD usuarios, tenants, roles; regions_allowed, datasets_allowed

### Descripción

Un administrador debe poder gestionar tenants, usuarios y roles, y asignar a cada usuario sus **regions_allowed** y **datasets_allowed** para que el modelo ABAC en la API restrinja el acceso a datos por región y dataset. Los endpoints deben estar protegidos (solo usuarios con rol admin o scope equivalente) y las respuestas deben ser coherentes con lo que luego se incluirá en el JWT.

### Qué desarrollar

- **Endpoints** (protegidos por middleware que compruebe rol admin o scope):
  - CRUD de tenants: crear, listar, obtener por id, actualizar, (soft) delete si aplica.
  - CRUD de roles: crear, listar, asignar scopes; asociación a tenant si es por-tenant.
  - CRUD de usuarios: crear (alta por admin), listar (filtrado por tenant), obtener por id, actualizar (incluyendo regions_allowed, datasets_allowed, roles), desactivar o eliminar.
- En la **actualización de usuario** (o en creación), permitir asignar y modificar `regions_allowed` y `datasets_allowed` (listas o JSON) que se persistirán y se incluirán en el JWT en el próximo login o refresh.
- Comprobar en los tests que tras actualizar regions_allowed o datasets_allowed de un usuario, el siguiente login o refresh devuelve un JWT que contiene esos valores en los claims.

### Tests

- **Tests de integración**:
  - Crear tenant, crear rol, crear usuario asignado a ese tenant y rol; listar usuarios filtrando por tenant y comprobar que solo aparece ese usuario.
  - Actualizar usuario con regions_allowed = ["region-A"] y datasets_allowed = ["dataset-1"]; hacer login con ese usuario y comprobar que el access_token incluye en los claims regions_allowed y datasets_allowed con esos valores.
  - Request a un endpoint admin sin token o con token de usuario no admin → 403 (o 401).
- Criterio: CRUD completo operativo con autenticación admin; JWT emitido refleja los datos de permisos actualizados.

### Criterios de verificación (entregable completo)

1. Los endpoints de gestión (CRUD tenants, roles, usuarios) están implementados y protegidos por rol admin.
2. Es posible asignar y modificar regions_allowed y datasets_allowed en usuarios.
3. El JWT emitido tras login (o refresh) incluye tenant_id, roles, regions_allowed y datasets_allowed correctos.

---

## M2.5 — Redis: rate limit y lockouts

### Descripción

Para proteger frente a fuerza bruta y abuso, el Auth Service debe usar **Redis** para limitar el número de intentos de login por IP o por cuenta (rate limiting) y para aplicar **lockouts** temporales tras N intentos fallidos (bloqueo de la cuenta o de la IP durante X minutos). La configuración (límites, ventana de tiempo, duración del lockout) debe ser documentada.

### Qué desarrollar

- Integrar cliente Redis en el servicio (variables de entorno: REDIS_URL).
- **Rate limiting**: middleware o lógica en el endpoint de login que incremente un contador en Redis por clave (por ejemplo por IP o por email) en una ventana deslizante o fija; si se supera el límite (ej. 10 intentos por minuto por IP), responder con 429 Too Many Requests.
- **Lockout**: tras N intentos fallidos de login para un mismo email (o email+tenant), escribir en Redis una clave de lockout con TTL (ej. 15 minutos); en los siguientes intentos para ese email, responder 429 o 403 con mensaje "cuenta temporalmente bloqueada" hasta que expire el TTL.
- Documentar en README o en config los valores (límite de intentos, ventana, TTL de lockout) y cómo ajustarlos por entorno.
- Opcional: endpoint o script para desbloquear manualmente (admin) borrando la clave de Redis.

### Tests

- **Test de rate limit**: enviar más de N requests de login (válidos o no) desde la misma IP (o mismo usuario) en la ventana configurada; comprobar que a partir del límite se recibe 429 (o el código acordado).
- **Test de lockout**: enviar N intentos fallidos con el mismo email; el siguiente intento (incluso con contraseña correcta) debe devolver 429/403 indicando bloqueo; tras esperar el TTL (o borrar la clave en test), el login correcto debe volver a funcionar.
- Los tests pueden usar Redis real en un contenedor o un mock de Redis (ioredis-mock o similar) que soporte las operaciones usadas.

### Criterios de verificación (entregable completo)

1. La configuración de Redis (URL, uso para rate limit y lockout) está documentada.
2. Un test que simula múltiples intentos fallidos verifica que se aplica el bloqueo temporal y que la respuesta es 429 o 403 según diseño.

---

## M2.6 — Docker Compose local (Postgres + Redis + Auth) y variables de entorno documentadas

### Descripción

Para desarrollo local, el equipo debe poder levantar el Auth Service junto con Postgres y Redis sin tener que instalar ni configurar cada uno por separado. Un **Docker Compose** que levante los tres servicios y un archivo **.env.example** (o documentación clara de variables) permiten reproducir el entorno y ejecutar tests de integración o E2E contra el servicio real.

### Qué desarrollar

- Crear `docker-compose.yml` (en el repo Auth o en la raíz del monorepo) con servicios:
  - **postgres**: imagen oficial, puerto 5432, volumen para persistencia, variables POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB.
  - **redis**: imagen oficial, puerto 6379.
  - **auth**: build del Dockerfile del servicio Auth, puertos expuestos (ej. 3001), variables de entorno DATABASE_URL (apuntando a postgres), REDIS_URL (apuntando a redis), JWT_ISSUER, JWT_AUDIENCE, y rutas o secretos para las claves RS256 (en dev puede ser un par generado y montado como volumen o env).
- Asegurar que el servicio Auth espera a que Postgres y Redis estén listos (healthcheck o script wait-for).
- Crear **.env.example** con todas las variables necesarias (DATABASE_URL, REDIS_URL, JWT_ISSUER, JWT_AUDIENCE, REDIS_RATE_LIMIT_WINDOW, etc.) y valores de ejemplo o placeholders; documentar en README qué hace cada variable.
- README: sección "Desarrollo local" con los pasos: `docker-compose up -d`, `npm run migrate`, `npm run dev` si el código se ejecuta fuera del contenedor, o `docker-compose up` si Auth corre dentro del compose.

### Tests

- **Test E2E o de integración**: levantar el stack con `docker-compose up -d` (o equivalente), ejecutar migraciones, ejecutar el servicio Auth (en host o en contenedor); enviar una petición POST de login con un usuario creado por seed o por API; comprobar que la respuesta es 200 y contiene tokens. Opcional: verificar que GET /.well-known/jwks.json devuelve 200.
- Criterio: el flujo descrito en README permite a un desarrollador hacer login exitoso contra el servicio local en menos de 10 minutos.

### Criterios de verificación (entregable completo)

1. `docker-compose up` deja Postgres, Redis y Auth operativos (o documenta cómo levantar Auth por separado contra compose).
2. Las variables de entorno están documentadas en .env.example y en README.
3. Un test de integración o E2E verifica que el login contra el servicio local (o contra el stack) es exitoso.
