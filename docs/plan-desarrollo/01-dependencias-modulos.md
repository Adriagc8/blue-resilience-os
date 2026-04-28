# Dependencias entre módulos

## Grafo de dependencias

Un módulo **A** depende de **B** si el desarrollo o la ejecución de A requiere que B esté implementado o desplegado (contratos, APIs, colas, almacenamiento). La UI (M16) y la API (M1) dependen del Auth (M2); los workers dependen de colas, S3 y PostGIS definidos en módulos previos.

```mermaid
flowchart TB
  M0[M0 Principios]
  M4[M4 Data Contracts]
  M2[M2 Auth]
  M1[M1 API]
  M3[M3 Event Ingestion]
  M5[M5 Raw Data Lake]
  M6[M6 Geospatial Core]
  M7[M7 ETL Workers]
  M8[M8 Quality Control]
  M9[M9 Impact Engine]
  M10[M10 Prioritization]
  M11[M11 Scenario Simulator]
  M12[M12 Operations]
  M13[M13 Reporting]
  M14[M14 ONDA Notary]
  M15[M15 Observability]
  M16[M16 UI Frontend]

  M0 -.->|"guía diseño"| M1
  M0 -.->|"guía diseño"| M3
  M0 -.->|"guía diseño"| M5
  M0 -.->|"guía diseño"| M6
  M0 -.->|"guía diseño"| M7
  M4 --> M3
  M4 --> M7
  M4 --> M13
  M2 --> M1
  M2 --> M16
  M1 --> M16
  M1 --> M10
  M1 --> M11
  M1 --> M12
  M3 --> M7
  M5 --> M7
  M5 --> M13
  M6 --> M7
  M6 --> M9
  M6 --> M10
  M6 --> M11
  M6 --> M12
  M7 --> M9
  M7 --> M8
  M8 --> M7
  M9 --> M10
  M12 --> M13
  M12 --> M14
  M13 --> M14
  M15 -.->|"instrumentación"| M1
  M15 -.->|"instrumentación"| M2
  M15 -.->|"instrumentación"| M3
  M15 -.->|"instrumentación"| M7
  M15 -.->|"instrumentación"| M13
```

- **Línea continua**: dependencia de implementación o runtime (B debe existir para que A funcione).
- **Línea punteada**: dependencia de diseño (M0) o transversal (M15 se aplica a varios servicios).

---

## Orden recomendado por fases

| Fase | Módulos | Requisitos previos |
|------|---------|--------------------|
| **0** | M0, M4 | Ninguno. M4 puede ir en paralelo o después de M0. |
| **1** | M2, M1, M3 | M2 primero. M1 necesita M2 (JWKS/JWT). M3 necesita M4 (schemas). |
| **2** | M5, M6 | Ninguno de otros módulos; pueden ir en paralelo entre sí y con Fase 1. |
| **3** | M7, M8, M9, M10, M11 | M7: M3, M4, M5, M6. M8: M7. M9: M6 (y M7 si features vienen de ETL). M10: M6, M1 (jobs). M11: M6, M1. |
| **4** | M12, M13, M14 | M12: M1 (y opcional M6). M13: M1, M5, M6/M12. M14: M13; disparos desde M12, M7. |
| **5** | M15, M16 | M15: sin bloqueo; aplicar por servicio. M16: M1 y M2 operativos. |

---

## Criterios de “módulo listo para integrar”

Un módulo se considera **listo para que otro dependa de él** cuando se cumple todo lo siguiente:

1. **Contrato estable**: APIs, mensajes o esquemas que exponen están documentados y no cambian de forma breaking sin versión (p. ej. OpenAPI, JSON Schema, formato de mensaje SQS).
2. **Entregables completados**: Todos los entregables del módulo han pasado sus criterios de verificación (ver [02-entregables-verificacion.md](02-entregables-verificacion.md)).
3. **Tests pasando**: Tests unitarios e integración asociados al módulo están en verde en CI.
4. **Despliegue verificable**: El módulo se puede desplegar en un entorno de integración (p. ej. staging) y los dependientes pueden conectarse (URLs, colas, permisos IAM documentados).

Los módulos transversales (M0, M4, M15) se consideran “listos” cuando la documentación y los artefactos (schemas, ADRs, configuración de observabilidad) están publicados y el equipo los usa como referencia.
