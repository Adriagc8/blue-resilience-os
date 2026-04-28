# M0. Principios del sistema — Entregables (descripción extensa)

El módulo M0 no genera código ejecutable; establece las **reglas base** del Blue Resilience OS (eventos, grid H3, separación de capas, pipelines event-driven) y debe quedar reflejado en documentación, ADRs y proceso de revisión para que todos los módulos los respeten.

Referencia: [../../modulos/M00-principios-sistema.md](../../modulos/M00-principios-sistema.md).

---

## M0.1 — Documento M00-principios-sistema.md publicado y referenciado como obligatorio

### Descripción

El documento `docs/modulos/M00-principios-sistema.md` es la **fuente de verdad** de los principios del sistema. Debe existir, estar completo y ser la referencia a la que se enlaza desde el README raíz (o desde cada repositorio) para que cualquier desarrollador o revisador sepa qué reglas aplicar. La revisión de PRs debe exigir que los cambios que afecten a arquitectura o flujos de datos cumplan con M0 (por ejemplo: no introducir escrituras directas en raw sin pasar por evento, no calcular fuera del grid H3, etc.).

### Qué desarrollar

- Asegurar que el documento existe en `docs/modulos/M00-principios-sistema.md` con las secciones: Resumen, Alcance, Organización del proyecto, Stack técnico (patrones), Componentes conceptuales, Desarrollo (reglas base), Inputs/outputs, Consideraciones, Referencias cruzadas.
- En el README raíz del monorepo (o en el README de cada repo relevante) añadir una sección **"Principios"** o **"Arquitectura"** que enlace explícitamente a este documento.
- En CONTRIBUTING.md, en la descripción del template de PR o en las guías de revisión de código, incluir un requisito del tipo: "Los cambios que afecten a ingestión de datos, almacenamiento, cálculos geoespaciales o pipelines deben alinearse con los principios de [M0](docs/modulos/M00-principios-sistema.md)."

### Tests

No hay tests automatizados para documentación. La verificación es manual y de proceso:

- **Revisión de contenido**: comprobar que M00-principios-sistema.md contiene las reglas (eventos, grid H3, capas raw/operational/evidence, event-driven) y que los enlaces internos a otros módulos son correctos.
- **Revisión de enlaces**: comprobar que desde el README raíz (o repos) se puede llegar al documento con un solo clic.
- **Revisión de proceso**: en un PR de ejemplo que toque arquitectura, comprobar que la checklist o las instrucciones de revisión mencionan M0.

### Criterios de verificación (entregable completo)

1. El documento existe en `docs/modulos/M00-principios-sistema.md` y está completo.
2. El README raíz (o el de cada repo) incluye una sección que enlaza a M0.
3. Existe documentación de revisión de PR (CONTRIBUTING, template de PR o guía de code review) que exige cumplimiento de M0 cuando aplique.

---

## M0.2 — ADR-001 que registra adopción de principios (eventos, grid H3, capas, event-driven)

### Descripción

Un **Architecture Decision Record (ADR)** deja constancia de las decisiones arquitectónicas y su contexto. ADR-001 debe registrar la adopción de los principios de M0: tratar toda entrada como evento, proyectar cálculos al grid H3 con ventanas temporales, separar capas (raw, operational, evidence) y usar pipelines event-driven (API → SQS → Lambdas → DB/S3). Así, futuros cambios que cuestionen estas decisiones tendrán un registro explícito del porqué.

### Qué desarrollar

- Crear la carpeta `docs/adr/` en la raíz del proyecto (o donde se centralice la documentación).
- Añadir una **plantilla de ADR** (por ejemplo `docs/adr/template.md`) con secciones: Título, Estado, Contexto, Decisión, Consecuencias, Referencias.
- Redactar `docs/adr/001-adopcion-principios-m0.md` (o nombre equivalente) que:
  - Describa el contexto: necesidad de una plataforma data-to-decision con trazabilidad y auditoría.
  - Registre la decisión: adoptar los principios descritos en M0 (eventos, H3, capas, event-driven).
  - Cite explícitamente `docs/modulos/M00-principios-sistema.md` como referencia.
  - Resuma consecuencias (coherencia entre módulos, necesidad de schemas y colas, etc.).
- Enlazar el ADR desde el README o desde un índice en `docs/adr/README.md` para que sea descubrible.

### Tests

No hay tests automatizados. Verificación:

- **Existencia**: comprobar que `docs/adr/` existe, que la plantilla está presente y que el archivo ADR-001 existe.
- **Contenido**: comprobar que ADR-001 describe contexto, decisión (adopción de M0), consecuencias y referencia a M0.
- **Descubribilidad**: comprobar que desde la documentación raíz (README o índice de docs) se puede acceder al ADR.

### Criterios de verificación (entregable completo)

1. La carpeta `docs/adr/` existe y contiene una plantilla de ADR.
2. ADR-001 describe las decisiones (eventos, grid H3, capas, event-driven) y cita M0.
3. El ADR está enlazado desde README o desde documentación de arquitectura.

---

## M0.3 — Checklist de onboarding (docs/onboarding.md o equivalente)

### Descripción

Un **checklist de onboarding** permite que un nuevo desarrollador o colaborador sepa por dónde empezar: qué leer primero, qué configurar y en qué orden. Para Blue Resilience OS es esencial que antes de tocar código de ingestión, ETL, API o UI se hayan leído M0 (principios) y M4 (contratos de datos), y que se disponga de instrucciones para levantar un entorno local mínimo (por ejemplo API + Auth + Postgres + Redis, o solo los servicios que se vayan a modificar).

### Qué desarrollar

- Crear el documento `docs/onboarding.md` (o `docs/guia-desarrollo.md` / equivalente) con al menos:
  - **Lectura obligatoria**: enlace a M0 (principios) y M4 (data contracts); breve explicación de por qué son previos al desarrollo.
  - **Requisitos**: Node.js, Python, Docker, cuentas o herramientas necesarias (Git, IDE, etc.).
  - **Configuración del entorno**: pasos para clonar repos, instalar dependencias, configurar variables de entorno (`.env.example` o documentación por servicio), y levantar servicios locales (Docker Compose de Auth, API, Postgres, Redis, etc.).
  - Opcional: enlaces a documentación de cada módulo en `docs/modulos/` y al plan de desarrollo en `docs/plan-desarrollo/`.
- Asegurar que el documento es accesible desde la raíz de la documentación (enlace en README principal o en índice de `docs/`).

### Tests

No hay tests automatizados. Verificación:

- **Contenido**: comprobar que el documento incluye "leer M0 y M4" (o equivalentes) y pasos para configurar entorno local.
- **Enlaces**: comprobar que los enlaces a M0, M4 y, si aplica, a Docker Compose o scripts de arranque son válidos.
- **Accesibilidad**: comprobar que desde README o `docs/` se puede llegar al documento en uno o dos clics.

### Criterios de verificación (entregable completo)

1. El documento de onboarding existe e incluye la obligación de leer M0 y M4.
2. Incluye pasos concretos para configurar el entorno local (variables, Docker, etc.).
3. Está enlazado desde la documentación raíz y es fácilmente localizable.

---

## M0.4 — Sección "Principios" en README con enlace a M0 y exigencia para PRs

### Descripción

El README del proyecto (o de cada repositorio que forme parte del Blue Resilience OS) debe dejar claro que el sistema se rige por unos principios arquitectónicos y que los cambios que los afecten deben alinearse con ellos. Una sección **"Principios"** o **"Arquitectura"** con enlace a M0, junto con una exigencia explícita en el proceso de PR (CONTRIBUTING o descripción del PR), garantiza que los revisores y los autores de cambios tengan presente M0.

### Qué desarrollar

- En el README raíz (monorepo) o en el README de cada repo (API, Auth, workers, UI):
  - Añadir una sección titulada por ejemplo **"Principios"** o **"Arquitectura y principios"**.
  - Incluir un párrafo breve: el proyecto sigue los principios del Blue Resilience OS (eventos, grid H3, capas de datos, pipelines event-driven) y un enlace al documento M0: `[Principios del sistema (M0)](docs/modulos/M00-principios-sistema.md)` (ajustar ruta si los docs están en otro repo o ruta).
- En CONTRIBUTING.md, en el template de Pull Request o en la guía de code review:
  - Incluir un ítem o pregunta del tipo: "¿Este cambio es coherente con los [principios M0](docs/modulos/M00-principios-sistema.md) (eventos, grid H3, capas, event-driven)? (Sí / No / N/A)."
  - Opcional: en la descripción del template de PR, recordar que los cambios que afecten a ingestión, almacenamiento o pipelines deben revisarse frente a M0.

### Tests

No hay tests automatizados. Verificación:

- **README**: comprobar que la sección existe, que el enlace a M0 es correcto y que el texto es comprensible.
- **CONTRIBUTING / template de PR**: comprobar que existe una mención a M0 o una pregunta sobre alineación con los principios en el proceso de PR.

### Criterios de verificación (entregable completo)

1. El README tiene una sección que enlaza al documento M0 (principios del sistema).
2. En CONTRIBUTING, en el template de PR o en la guía de revisión se indica que los cambios deben alinearse con M0 cuando corresponda.
