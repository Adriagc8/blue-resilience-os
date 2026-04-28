# ADR-001: Adopción de los principios del sistema (M0)

## Estado

Aceptado

## Contexto

Blue Resilience OS es una plataforma de gobierno **data-to-decision** para contaminación plástica y resiliencia azul. Se requiere:

- **Trazabilidad**: saber de dónde proviene cada dato y poder auditar su flujo.
- **Auditoría**: soportar cumplimiento normativo y reproducibilidad de resultados.
- **Coherencia**: que todos los módulos (API, ingestión, ETL, geospatial, reporting) compartan las mismas reglas de datos y flujos.
- **Escalabilidad**: desacoplar la API del procesamiento pesado y permitir que los workers escalen por mensajes.

Sin principios explícitos y compartidos, se corre el riesgo de introducir escrituras directas en almacenamiento, cálculos fuera de un grid geoespacial común, o pipelines síncronos que acoplen la API al tiempo de los cálculos.

## Decisión

Adoptamos los principios definidos en **[M0. Principios del sistema](../modulos/M00-principios-sistema.md)** como reglas base para todo el proyecto:

1. **Todo lo que entra al sistema se trata como evento.** No hay uploads opacos; cada entrada tiene tipo de evento, payload validado y trazabilidad hasta la capa raw.

2. **Todo cálculo se proyecta a un grid H3 con ventanas temporales.** Las métricas y scores son por celda y por ventana (daily/weekly/monthly). No se almacenan agregados sin celda o sin ventana temporal.

3. **Separación estricta de capas:** Raw (S3, inmutable), Operational (PostGIS, geo/temporal), Evidence/exports (S3 + hashes para auditoría).

4. **Pipelines event-driven:** La API publica jobs a colas (p. ej. SQS); Lambdas o workers consumen, procesan y escriben en DB/S3; si hace falta continuar el flujo, se publican nuevos mensajes.

Estos principios se aplican a ingestión de datos, almacenamiento, cálculos geoespaciales y pipelines. La revisión de PRs debe exigir que los cambios que los afecten estén alineados con M0.

## Consecuencias

- **Positivas:**
  - Coherencia entre módulos: todos usan el mismo modelo de eventos, grid H3 y capas.
  - Trazabilidad y auditoría gracias a raw inmutable y evidence con hashes.
  - Escalabilidad del procesamiento vía colas y workers.
  - Un único documento (M0) como referencia para diseño y revisión.

- **Negativas / trade-offs:**
  - Necesidad de definir y mantener schemas de eventos (M4) y colas (SQS u equivalente).
  - Todo nuevo tipo de dato o métrica debe pasar por el flujo evento → validación → raw → workers → operational/evidence.
  - Los desarrolladores deben conocer M0 (y M4) antes de tocar código de ingestión, ETL, API o UI; por eso el onboarding incluye su lectura obligatoria.

## Referencias

- [M0. Principios del sistema](../modulos/M00-principios-sistema.md) — Documento de referencia.
- [M4. Data Contracts & Schemas](../modulos/M04-data-contracts-schemas.md) — Definición formal de eventos y versionado.
- [CONTRIBUTING.md](../../CONTRIBUTING.md) — Exigencia de alineación con M0 en PRs.
