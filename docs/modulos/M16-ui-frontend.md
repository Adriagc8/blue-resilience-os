# M16. User Interface (UI / Frontend)

## Resumen

Aplicación web que permite a los usuarios interactuar con Blue Resilience OS. La UI es el **cliente principal del sistema**: desde ella se visualizan mapas, se analizan indicadores, se gestionan campañas e intervenciones y se solicitan reportes o evidence packs. **No ejecuta lógica de negocio ni cálculos científicos**; consume los servicios expuestos por la API (M1) y el Auth (M2) y presenta la información de forma interactiva y comprensible.

## Alcance

La UI cubre cuatro áreas principales:

1. **Geo Dashboard (mapa principal)**: visualización del grid H3, capas (plastic pressure, biodiversity sensitivity, socioeconomic relevance, priority score, coverage/interventions), filtros por región/campaña/tipo/dataset, selector temporal (daily/weekly/monthly), panel de detalles por celda (KPIs, historial, intervenciones).
2. **Analytics & Insights**: rankings de regiones y celdas prioritarias, evolución temporal de indicadores, comparativas before/after, KPIs agregados por país/región/campaña.
3. **Operations**: crear y editar campañas, definir zonas de intervención, asignar presupuesto y responsables, seguimiento de ejecución y estado.
4. **Reporting & Evidence**: solicitud de generación de reportes, monitorización del estado del job, descarga de evidence packs y datasets exportados.

**No incluye**: ingestión de datos, procesamiento científico, pipelines de datos, cálculos de impacto o simulación (eso vive en M7, M9, M11, M13).

## Organización del proyecto

Repositorio recomendado: `blue-resilience-ui` o `blue-resilience-frontend`.

```
blue-resilience-ui/
├── src/
│   ├── app/                    # Next.js App Router (si se usa)
│   │   ├── layout.tsx
│   │   ├── page.tsx
│   │   ├── (auth)/
│   │   │   ├── login/
│   │   │   └── callback/
│   │   ├── dashboard/          # Geo Dashboard
│   │   ├── analytics/          # Analytics & Insights
│   │   ├── operations/         # Campañas e intervenciones
│   │   └── reporting/         # Reportes y evidence
│   ├── components/
│   │   ├── map/               # Mapa, capas H3, controles
│   │   ├── panels/            # Detalle celda, rankings, KPIs
│   │   ├── forms/             # Campañas, intervenciones
│   │   └── ui/                # Componentes base (Radix/Shadcn)
│   ├── lib/
│   │   ├── api.ts             # Cliente API (fetch + JWT)
│   │   ├── auth.ts            # Login, refresh, almacenamiento token
│   │   └── queryClient.ts     # TanStack Query
│   ├── stores/                # Zustand o slices Redux
│   ├── hooks/                 # useMapLayers, useCampaigns, etc.
│   └── types/                 # Tipos TS alineados con API
├── public/
├── tests/
│   ├── unit/
│   └── e2e/
├── package.json
├── tailwind.config.ts
├── next.config.js
└── Dockerfile
```

- **Rutas**: organizar por feature (dashboard, analytics, operations, reporting) para escalabilidad.
- **API client**: centralizar llamadas a la API (M1) con interceptores para JWT y refresh; base URL configurable por entorno.
- **Tipos**: pueden generarse desde OpenAPI (M1) o mantenerse a mano en sincronía con los contratos.

## Stack técnico

- **Framework**: React + Next.js (App Router o Pages según versión).
- **Lenguaje**: TypeScript.
- **Mapa**: Mapbox GL JS o deck.gl para renderizado del grid H3 y capas.
- **Estado**: Zustand o Redux Toolkit (estado global de capas, filtros, sesión).
- **Data fetching**: TanStack Query (React Query) para cache, refetch y estado de carga/error.
- **UI**: TailwindCSS + Radix UI o Shadcn UI.
- **Build**: Node.js + npm/yarn; Docker para despliegue (estático o SSR según necesidad).

## Componentes

| Componente | Responsabilidad |
|------------|-----------------|
| **Geo Dashboard** | Mapa interactivo con grid H3; toggle de capas (plastic pressure, biodiversity, socioeconomic, priority, coverage); filtros (región, campaña, tipo, dataset) y selector temporal; panel de detalle al hacer clic en celda (KPIs, historial, intervenciones). |
| **Analytics** | Vistas de rankings (regiones, celdas), gráficos de evolución temporal, comparativas before/after por intervención, KPIs agregados; datos vía API (M1). |
| **Operations** | Formularios y listados de campañas e intervenciones; CRUD; selección de zonas (mapa o lista de celdas); asignación de presupuesto y responsables; estados y seguimiento. |
| **Reporting** | Formulario de solicitud de reporte (tipo, parámetros); polling o notificación del estado del job; botón de descarga cuando el reporte está listo (URL firmada desde API). |
| **Auth flow** | Página de login (redirige a Auth Service M2); callback con tokens; almacenamiento seguro (memory o httpOnly cookie); envío de JWT en requests a la API; refresh antes de expiración. |
| **API client** | Funciones por dominio (map, rankings, campaigns, reporting); inyección de Authorization header; manejo de 401 y refresh; base URL desde env. |

## Desarrollo

### Levantar entorno local

- Node.js LTS; `npm install`; variables de entorno: `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_AUTH_URL` (o URLs completas del Auth y API en dev).
- `npm run dev` para desarrollo; la UI apunta a API y Auth en local o en entorno compartido.
- Opcional: Docker Compose con API + Auth + UI para desarrollo integrado.

### Flujo de trabajo

- **Visualización**: la UI pide capas y datos agregados a la API; no carga el dataset crudo completo; usa parámetros (bbox, resolución, ventana temporal) para limitar el payload.
- **Operaciones**: crear/editar campaña o intervención → POST/PATCH a la API → la API persiste y puede publicar a SQS; la UI muestra confirmación y actualiza listados vía React Query.
- **Reportes y trabajos largos**: la UI envía solicitud a la API → la API crea job en SQS y devuelve `job_id` → la UI hace polling a un endpoint de estado (o usa WebSocket si se implementa) → cuando está listo, se muestra enlace de descarga (URL firmada).

### Puntos de extensión

- Nuevas capas en el mapa: añadir toggle y parámetro en la llamada a la API; la API ya debe exponer la capa (coordinación con M1 y M6).
- Nuevo tipo de reporte: nuevo formulario y parámetros; endpoint de la API para solicitar y listar ese tipo.
- Simulaciones (M11): si la API expone “solicitar simulación” y “consultar resultado”, la UI puede añadir un flujo específico (formulario → job_id → polling → visualización de escenarios).

## Inputs y outputs

- **Input**: JWT emitido por Auth Service (M2); parámetros de consulta (región, fecha, filtros) enviados por el usuario; acciones (crear campaña, solicitar reporte, ejecutar simulación) como requests a la API.
- **Output**: mapas interactivos (capas H3), dashboards analíticos, formularios operativos, descargas de reportes y evidence packs (mediante redirección o descarga desde URL firmada devuelta por la API).

Los formatos de request/response los define la API (M1); la UI debe alinearse con OpenAPI o con la documentación de endpoints.

## Consideraciones

- **Separación de responsabilidades**: la UI no realiza cálculos ni lógica de negocio crítica; impacto, simulación y agregación viven en Impact Engine, ETL, PostGIS y Reporting Module.
- **Seguridad**: no almacenar secretos en el frontend; manejo seguro del JWT (evitar localStorage si hay riesgo XSS; preferir memory o cookies seguras); refresco de token mediante Auth Service.
- **Rendimiento**: no cargar datasets completos; usar agregaciones y filtros en backend; cache en cliente con React Query (staleTime, cacheTime) para reducir llamadas.
- **Escalabilidad**: arquitectura modular por features (map, analytics, operations, reporting); componentes reutilizables para mapas y paneles de datos; lazy loading de rutas si el bundle crece.
- **Accesibilidad y UX**: criterios de accesibilidad (WCAG) y diseño responsive según audiencia (gestores, técnicos, decisores).

## Referencias cruzadas

- [M1. API Service](M01-api-service.md): acceso a datos (mapa, rankings, ops) y operaciones (reportes, descargas).
- [M2. Auth Service](M02-auth-service.md): autenticación y autorización; emisión y refresco de JWT.
- [M12. Operations Module](M12-operations-module.md): lógica de campañas e intervenciones expuesta vía API; la UI consume esos endpoints.
- [M13. Reporting & Evidence Packs](M13-reporting-evidence-packs.md): generación de reportes y evidence; la UI solicita y descarga vía API.
- [M9. Impact Engine](M09-impact-engine.md): consumo indirecto; la UI muestra scores y capas que la API obtiene de datos calculados por M9.
