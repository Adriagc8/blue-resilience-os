# Architecture Decision Records (ADR)

Registro de decisiones de arquitectura del Blue Resilience OS. Cada ADR documenta el contexto, la decisión y las consecuencias de una elección relevante para el sistema.

## Índice de ADRs

| ID    | Título                                      | Estado   |
|-------|---------------------------------------------|----------|
| [001](001-adopcion-principios-m0.md) | Adopción de los principios del sistema (M0) | Aceptado |

## Crear un nuevo ADR

1. Copia la [plantilla](template.md) y renómbrala con el número siguiente (p. ej. `002-titulo-decision.md`).
2. Rellena: Estado, Contexto, Decisión, Consecuencias y Referencias.
3. Añade una fila a la tabla de este README con el enlace y el estado del nuevo ADR.

Los ADRs que afecten a ingestión, almacenamiento, grid H3 o pipelines deben citar y alinearse con los [principios M0](../modulos/M00-principios-sistema.md).
