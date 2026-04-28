# Blue Resilience OS

Plataforma de gobierno **data-to-decision** para contaminación plástica y resiliencia azul. Permite ingesta de eventos, cálculos geoespaciales sobre grid H3, evidencia auditable y pipelines event-driven.

## Principios

El proyecto sigue los principios del Blue Resilience OS: **eventos** como unidad de entrada, **grid H3** para proyección de cálculos, **capas de datos** (raw, operational, evidence) y **pipelines event-driven** (API → colas → workers → DB/S3). Cualquier cambio que afecte a arquitectura o flujos de datos debe alinearse con estos principios.

- **[Principios del sistema (M0)](docs/modulos/M00-principios-sistema.md)** — Fuente de verdad de las reglas base.

## Documentación

- [Módulos del sistema](docs/modulos/README.md) — Índice de módulos (M0–M16) y dependencias.
- [Plan de desarrollo](docs/plan-desarrollo/) — Entregables, dependencias y criterios de verificación.
- [Onboarding](docs/onboarding.md) — Lectura obligatoria (M0, M4) y configuración del entorno local.
- [Decisiones de arquitectura (ADR)](docs/adr/README.md) — Registro de decisiones y adopción de principios.

## Contribuir

Consulta [CONTRIBUTING.md](CONTRIBUTING.md) para instrucciones de contribución y el requisito de alineación con los principios M0 en cambios que afecten a ingestión, almacenamiento, cálculos geoespaciales o pipelines.
