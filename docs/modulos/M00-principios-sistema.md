# M0. Principios del sistema

## Resumen

Blue Resilience OS es una plataforma de gobierno **data-to-decision** para contaminación plástica y resiliencia azul. Se basa en **eventos**, **celdas geoespaciales (grid H3)** y **evidencia auditable**. Este documento define las reglas base que todos los módulos del sistema deben respetar para mantener coherencia arquitectónica, trazabilidad y capacidad de auditoría.

## Alcance

- Establecer los principios que rigen el diseño y la implementación de todos los módulos.
- No define APIs ni esquemas concretos (eso corresponde a M4 y a cada módulo); define **cómo** debe comportarse el sistema en conjunto.

## Organización del proyecto

Los principios M0 no viven en un repositorio propio: son **transversales** y deben estar referenciados desde:

- **Documentación raíz**: `docs/` o `docs/modulos/README.md` con enlace a este documento.
- **ADR (Architecture Decision Records)**: decisiones que citen estos principios.
- **Onboarding**: checklist para nuevos desarrolladores (leer M0 y M4 antes de tocar código).

Estructura sugerida a nivel de monorepo o multi-repo:

```
blue-resilience-os/
├── docs/
│   ├── modulos/
│   │   ├── M00-principios-sistema.md   # Este documento
│   │   └── ...
│   └── adr/                            # Opcional: decisiones que aplican M0
├── schemas/                            # M4: contratos de eventos
├── blue-resilience-api/                # M1
├── blue-resilience-auth/               # M2
└── ...
```

Cualquier nuevo módulo o servicio debe declarar en su README que cumple con M0 (eventos, grid H3, separación de capas, event-driven).

## Stack técnico

M0 no impone un stack concreto; sí impone **patrones** que se materializan con:

- **Eventos**: colas (p. ej. SQS), mensajes con envelope estándar.
- **Grid H3**: PostGIS + librería H3 para resolución de celdas.
- **Almacenamiento**: S3 (raw, curated, evidence, exports) y PostGIS (operational).
- **Pipelines**: Lambdas o workers que consumen/producen mensajes y escriben en DB/S3.

## Componentes (conceptuales)

| Componente | Descripción |
|------------|-------------|
| **Evento** | Unidad mínima de entrada: todo lo que entra al sistema se modela como evento con tipo, payload y metadatos. |
| **Grid H3** | Malla de celdas hexagonales (H3) donde se proyectan cálculos; resolución configurable por país/escala. |
| **Capa Raw** | Almacenamiento inmutable (S3) de eventos tal cual llegaron. |
| **Capa Operational** | Datos geo/temporales en PostGIS (features, scores, celdas). |
| **Capa Evidence/Exports** | S3 + hashes para auditoría y descargas. |
| **Pipeline event-driven** | Flujo API → SQS → Lambdas → DB/S3 → (opcional) nuevas colas. |

## Desarrollo

### Reglas base a aplicar en todo desarrollo

1. **Todo lo que entra al sistema se trata como evento.**  
   No hay “uploads” opacos: cada entrada (cleanup, sensor, lab, intervención, etc.) debe tener tipo de evento, payload validado y posibilidad de trazabilidad hasta raw.

2. **Todo cálculo se proyecta a un grid H3 con ventanas temporales.**  
   Las métricas y scores son por celda y por ventana (daily/weekly/monthly). No se almacenan agregados “sueltos” sin celda o sin ventana temporal.

3. **Separación estricta de capas:**
   - **Raw (immutable)**: S3; nunca se sobrescribe; solo append o nuevos objetos.
   - **Operational (geo/time)**: PostGIS; datos derivados, features, scores.
   - **Evidence/exports**: S3 + hashes; packs para auditoría y descargas.

4. **Pipelines event-driven:**  
   La API no ejecuta trabajos pesados; publica jobs a SQS. Lambdas (u otros workers) consumen, procesan y escriben en DB/S3; si hace falta continuar el flujo, se publican nuevos mensajes a colas.

### Puntos de extensión

- Añadir un **nuevo tipo de evento**: definir schema en M4, endpoint o ingesta en M3, y workers que lo consuman (M7, etc.).
- Añadir una **nueva métrica por celda**: extender tablas/features en M6 y los workers que las alimentan (M7, M9).
- Añadir **evidencia**: escribir en la capa evidence con hashes y referencias (M13, M14).

## Inputs y outputs (a nivel de sistema)

- **Inputs**: eventos de fuentes externas (app, IoT, laboratorio, federación, operaciones); peticiones API (autenticadas con JWT de M2).
- **Outputs**: APIs JSON/GeoJSON, mapas, rankings, reportes, evidence packs y URLs de descarga; mensajes en colas para procesamiento asíncrono.

Los formatos concretos de eventos y APIs se definen en M4 y en la especificación de cada módulo.

## Consideraciones

- **Auditoría**: raw inmutable + evidence con hashes permite reproducibilidad y cumplimiento normativo.
- **Escalabilidad**: event-driven evita acoplar la API al tiempo de los cálculos; los workers escalan por mensajes.
- **Consistencia**: usar siempre el mismo grid H3 y las mismas ventanas temporales evita inconsistencias entre módulos.
- **Seguridad**: la API valida JWT (M2); los datos sensibles en S3/PostGIS deben estar protegidos (KMS, IAM, red).

## Referencias cruzadas

- [M4. Data Contracts & Schemas](M04-data-contracts-schemas.md): definición formal de eventos y versionado.
- [M3. Event Ingestion Gateway](M03-event-ingestion-gateway.md): entrada de eventos y envelope estándar.
- [M5. Raw Data Lake](M05-raw-data-lake.md): capa raw en S3.
- [M6. Geospatial Core](M06-geospatial-core.md): grid H3 y tablas operational.
