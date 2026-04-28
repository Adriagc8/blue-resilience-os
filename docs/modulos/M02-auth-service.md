# M2. Auth Service

## Resumen

Servicio dedicado a la gestión de **usuarios**, **tenants**, **roles**, **permisos** y a la emisión de **tokens JWT**. La API (M1) valida los tokens con JWKS sin llamadas internas al Auth; el modelo de autorización es **ABAC** (Attribute-Based Access Control) mediante claims en el JWT.

## Alcance

- **Autenticación**: registro/alta (impulsado por admin), login, refresh, logout.
- **Gestión**: tenants (país, ministerio, región), roles, scopes y claims ABAC (regiones/datasets permitidos).
- **Tokens**: emisión de JWT RS256; publicación de JWKS para que la API y otros consumidores verifiquen firmas.
- **Revocación**: refresh tokens persistidos y revocables; opcional denylist para tokens de acceso si se requiere invalidación inmediata.

## Organización del proyecto

Repositorio recomendado: `blue-resilience-auth`.

```
blue-resilience-auth/
├── src/
│   ├── index.ts
│   ├── app.ts
│   ├── config/
│   │   └── env.ts
│   ├── middleware/
│   │   ├── rateLimit.ts
│   │   └── errorHandler.ts
│   ├── routes/
│   │   ├── auth.ts          # login, refresh, logout
│   │   ├── users.ts         # CRUD usuarios (admin)
│   │   ├── tenants.ts       # CRUD tenants
│   │   └── roles.ts         # roles y scopes
│   ├── services/
│   │   ├── authService.ts   # login, refresh, revocación
│   │   ├── userService.ts
│   │   ├── tenantService.ts
│   │   └── jwtService.ts    # emisión JWT, rotación claves, JWKS
│   ├── db/
│   │   ├── pool.ts
│   │   └── migrations/     # usuarios, tenants, roles, refresh_tokens
│   └── crypto/
│       └── keys.ts         # generación/rotación claves RS256, JWKS
├── tests/
├── package.json
├── tsconfig.json
└── Dockerfile
```

- **JWKS**: endpoint público `/.well-known/jwks.json` (o similar) que devuelve las claves públicas para verificación.
- **Redis**: sesiones o rate limit, lockouts, OTP si hay MFA.

## Stack técnico

- **Runtime**: Node.js + Express + TypeScript (alternativa: Python FastAPI).
- **Base de datos**: PostgreSQL (usuarios, tenants, roles, refresh_tokens, auditoría).
- **Redis**: rate limiting, lockouts tras fallos de login, almacenamiento OTP si hay MFA (TOTP).
- **Crypto**: RS256 para JWT; rotación de claves y exposición vía JWKS.

## Componentes

| Componente | Responsabilidad |
|------------|-----------------|
| **Login** | Validar credenciales, emitir access token (JWT) y refresh token; persistir refresh token; opcional MFA (TOTP). |
| **Refresh** | Canjear refresh token por nuevo access (y opcionalmente refresh) token; validar que el refresh no esté revocado. |
| **Logout** | Revocar refresh token (y opcionalmente añadir access token a denylist si se usa). |
| **JWKS** | Endpoint que sirve las claves públicas para que M1 (y otros) verifiquen la firma del JWT sin llamar al Auth. |
| **Gestión usuarios/tenants/roles** | CRUD para administradores; asociación usuario–tenant–roles; definición de regions_allowed, datasets_allowed para ABAC. |
| **Claims JWT** | Incluir en el token: tenant_id, roles, scopes, regions_allowed, datasets_allowed (y sub, exp, iat, etc.). |

## Desarrollo

### Levantar entorno local

- PostgreSQL y Redis (Docker Compose).
- Variables: `DATABASE_URL`, `REDIS_URL`, `JWT_ISSUER`, `JWT_AUDIENCE`, rutas o secretos para claves RS256.
- Generar par de claves para desarrollo o usar claves de prueba; exponer JWKS en `/jwks` o `/.well-known/jwks.json`.

### Flujo de trabajo

- **Alta de usuarios**: típicamente por un admin (no registro público); se asigna tenant y roles.
- **Login**: devolver access token (corta duración) y refresh token (más largo); refresh token guardado en DB para revocación.
- **Rotación de claves**: proceso seguro (script o job) que genera nuevo par RS256, actualiza JWKS y mantiene la clave anterior hasta que expiren los tokens emitidos con ella.

### Puntos de extensión

- **MFA (TOTP)**: opcional pero recomendable para entornos gobierno; flujo de enrolamiento y verificación en login; Redis para códigos OTP temporales.
- **Auditoría**: registrar en tabla de auditoría cada login, cambio de permisos y revocación para M15 y compliance.

## Inputs y outputs

- **Input**: credenciales (login), refresh token (refresh), body en gestión de usuarios/tenants/roles (admin).
- **Output**: JWT (access token), refresh token (opaque o JWT), JWKS (JSON con claves públicas); respuestas CRUD para gestión.

El formato del JWT (claims) debe estar documentado para que M1 implemente correctamente ABAC (regions_allowed, datasets_allowed, roles, scopes).

## Consideraciones

- **MFA (TOTP)**: recomendable en contextos gobierno; no bloqueante para una primera versión.
- **Auditoría**: registrar accesos y cambios de permisos para trazabilidad y compliance (M15).
- **Seguridad**: claves RS256 en entorno seguro; rotación periódica; HTTPS obligatorio en producción.
- **JWKS**: la API no debe llamar al Auth en cada request; solo verificar firma con JWKS (cachear JWKS si se desea).

## Referencias cruzadas

- [M1. API Service](M01-api-service.md): consume JWT y JWKS para autorización ABAC.
- [M15. Observability & Audit](M15-observability-audit.md): logs de auth y auditoría de accesos.
