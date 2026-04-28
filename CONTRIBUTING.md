# Guía de contribución

Gracias por contribuir a Blue Resilience OS. Sigue estas indicaciones para que tu contribución sea revisada y aceptada.

## Proceso básico

1. **Fork** del repositorio (si aplica) o crea una rama desde `main`.
2. Crea una **rama** con un nombre descriptivo (p. ej. `feat/m1-api-rutas-map`, `fix/auth-jwt-validation`).
3. Realiza tus cambios y **commits** con mensajes claros.
4. Abre un **Pull Request** contra la rama base indicada en el repositorio.
5. Responde a la revisión de código y asegúrate de que la checklist del PR esté cumplida.

## Alineación con los principios del sistema (M0)

Los cambios que afecten a **ingestión de datos**, **almacenamiento**, **cálculos geoespaciales** o **pipelines** deben alinearse con los [principios del sistema (M0)](docs/modulos/M00-principios-sistema.md). En concreto:

- No introducir escrituras directas en raw sin pasar por evento.
- No calcular fuera del grid H3; las métricas deben ser por celda y ventana temporal.
- Respetar la separación de capas (raw, operational, evidence).
- Mantener pipelines event-driven (API publica a colas; workers consumen y escriben en DB/S3).

En la descripción de tu PR, responde a esta pregunta de la checklist:

- **¿Este cambio es coherente con los [principios M0](docs/modulos/M00-principios-sistema.md) (eventos, grid H3, capas, event-driven)?**  
  Respuesta: **Sí** / **No** / **N/A** (y breve justificación si aplica).

Los revisores comprobarán que los cambios que toquen arquitectura o flujos de datos cumplan con M0 antes de aprobar el PR.

## Revisión de código

- Los PRs requieren al menos una aprobación.
- Los tests deben pasar (cuando existan para el ámbito modificado).
- La documentación de módulos afectados debe actualizarse si cambia el comportamiento o la API.

Si tienes dudas sobre si tu cambio afecta a M0, consulta [docs/modulos/M00-principios-sistema.md](docs/modulos/M00-principios-sistema.md) o coméntalo en el PR.
