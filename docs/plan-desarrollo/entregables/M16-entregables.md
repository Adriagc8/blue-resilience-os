# M16. User Interface (UI / Frontend) — Entregables (descripción extensa)

La UI es el **cliente web** del Blue Resilience OS: consume la **API** (M1) y el **Auth** (M2) para ofrecer **Geo Dashboard**, **Analytics**, **Operations** y **Reporting**. Incluye autenticación (login, JWT, refresh), API client por dominio, estado global (Zustand/Redux), TanStack Query y tests E2E.

Referencia: [../../modulos/M16-ui-frontend.md](../../modulos/M16-ui-frontend.md).

---

## M16.1 — Repo blue-resilience-ui: Next.js, React, TypeScript; estructura por features

### Descripción

El frontend debe vivir en el repositorio **blue-resilience-ui** (o carpeta equivalente) con **Next.js**, **React** y **TypeScript**. La estructura de carpetas debe organizarse por **features** (dashboard, analytics, operations, reporting) según la documentación M16, con componentes reutilizables, lib (API client, auth), stores y hooks. El proyecto debe **compilar** sin errores y tener script de tests ejecutable.

### Qué desarrollar

- Inicializar proyecto Next.js (App Router o Pages) con TypeScript; configurar TailwindCSS y opcionalmente Radix/Shadcn. Crear estructura: app/ (o pages/) con rutas por feature (dashboard, analytics, operations, reporting), components/ (map, panels, forms, ui), lib/ (api.ts, auth.ts, queryClient.ts), stores/, hooks/, types/. Alinear con el árbol descrito en M16.
- Configurar ESLint y Prettier; script npm run build que compile sin errores; script npm test que ejecute tests unitarios (Jest, Vitest o React Testing Library). README con descripción, requisitos (Node, variables de entorno NEXT_PUBLIC_API_URL, NEXT_PUBLIC_AUTH_URL) y enlace a M16.
- Tests unitarios de al menos un componente por área (ej. un componente del mapa, un formulario) y de hooks o utilidades (ej. useAuth, formatDate) para validar que el setup de tests funciona.

### Tests

- **Build**: npm run build termina con éxito (exit 0).
- **Unitarios**: tests de componentes que renderizan sin error (render de un botón, de un card); tests de hooks con mocks (ej. useQuery con datos mock). La suite npm test pasa.
- Revisión de que la estructura de carpetas coincide con la documentación del módulo M16.

### Criterios de verificación (entregable completo)

1. El repositorio está inicializado con Next.js, React y TypeScript y la estructura sigue la doc M16.
2. npm run build y npm test se ejecutan sin errores y al menos un conjunto básico de tests unitarios pasa.

---

## M16.2 — Auth: login (redirige M2), callback, almacenamiento JWT seguro, envío en requests, refresh

### Descripción

El flujo de **autenticación** debe: 1) Redirigir al usuario a la **página de login** del Auth Service (M2) o mostrar formulario que envíe credenciales a M2. 2) Tras login exitoso, **callback** (URL de retorno) con tokens (access_token, refresh_token) en query o en body. 3) **Almacenar** los tokens de forma segura (memoria, httpOnly cookie o storage encriptado; evitar localStorage si hay riesgo XSS). 4) **Incluir** el access_token en cada request a la API (header Authorization: Bearer). 5) **Refrescar** el token cuando expire o cuando la API devuelva 401 (llamar a M2 refresh, obtener nuevo access_token, reintentar la petición o redirigir a login).

### Qué desarrollar

- Página **/login** (o componente): botón o link que redirige a `${AUTH_URL}/login?redirect_uri=${CALLBACK_URL}` (o formulario que POST a M2 y recibe redirect con tokens). Página **/auth/callback** (o ruta que M2 redirige): leer tokens de la URL o del body, guardarlos (ej. en memoria en variable + cookie httpOnly si el backend setea la cookie, o en estado global), redirigir a /dashboard.
- **Auth context o store**: proporcionar access_token y función refresh. Al montar la app o al hacer la primera petición, leer token de donde se guardó; antes de cada petición a la API (o en interceptor), añadir Authorization: Bearer <token>. Si la API devuelve 401, llamar a M2 /refresh con refresh_token, guardar nuevo access_token, reintentar la petición; si refresh falla, redirigir a /login.
- Documentar en README el flujo (login → callback → uso del token) y las variables AUTH_URL, CALLBACK_URL.
- Tests E2E o de integración: abrir /login, simular redirect a callback con tokens en URL, comprobar que tras callback la app tiene token (p. ej. siguiente request a la API lleva header Authorization). Test de refresh: mock de API que devuelve 401 una vez y luego 200; mock de M2 refresh que devuelve nuevo token; comprobar que la petición se reintenta con el nuevo token.

### Tests

- **E2E o integración**: flujo completo de login (redirigir a M2 o simular callback con tokens) y comprobar que una petición posterior a la API incluye el header Authorization con el token recibido.
- Test de refresh: cuando la API devuelve 401, se llama al endpoint de refresh y la petición se reintenta con el nuevo token (mocks de fetch/API).
- Criterio: al menos un test automatizado verifica que el token se envía en las peticiones y que el refresh se dispara ante 401.

### Criterios de verificación (entregable completo)

1. El login redirige correctamente y el callback guarda los tokens; las peticiones a la API llevan Authorization.
2. Un test verifica el flujo de login y el envío del token (y opcionalmente el refresh ante 401).

---

## M16.3 — API client por dominio (map, rankings, campaigns, reporting); base URL y Auth; manejo 401

### Descripción

El **API client** debe exponer funciones por dominio (getMapLayers, getRankings, getCampaigns, createReport, etc.) que construyan la URL (base desde env), añadan el token de auth y manejen respuestas y errores. Ante **401**, debe intentar **refresh** del token y reintentar la petición (o redirigir a login si el refresh falla). La base URL y la inyección del token deben ser configurables (env y auth context).

### Qué desarrollar

- Módulo **lib/api.ts** (o por dominio: api/map.ts, api/rankings.ts, etc.) con funciones que llamen a fetch o axios: getMapLayers(params), getRankings(filters), getCampaigns(), createCampaign(body), requestReport(params), getReportStatus(reportId), getReportDownloadUrl(reportId). Cada función usa baseUrl desde process.env.NEXT_PUBLIC_API_URL y añade headers Authorization: Bearer <token> (token desde auth context o store). Centralizar la lógica de 401: interceptor o wrapper que en 401 llame a refresh y reintente una vez.
- Documentar las funciones (JSDoc o README) y los parámetros que espera cada endpoint. Tipos TypeScript para request/response alineados con OpenAPI (M1) si se generan.
- Tests con mocks de fetch: llamada a getMapLayers con token mock → request tiene header Authorization y URL correcta; respuesta 401 → se llama a refresh y se reintenta (mock de refresh que devuelve nuevo token).

### Tests

- **Unitarios**: mock de fetch que devuelve 200 y body JSON; getMapLayers() → assert de que la URL y el header Authorization están presentes y de que la función resuelve con los datos. Mock que devuelve 401 → assert de que se intenta refresh (spy del refresh) y que se reintenta la petición (o que se redirige a login si refresh falla).
- Criterio: las funciones por dominio están cubiertas por tests que verifican headers, URL y manejo de 401.

### Criterios de verificación (entregable completo)

1. Existen funciones por dominio (map, rankings, campaigns, reporting) que usan base URL y token inyectados.
2. Los tests verifican que las peticiones llevan el token y que el manejo de 401 (refresh o logout) funciona con mocks.

---

## M16.4 — Geo Dashboard: mapa, capas H3, filtros (región, campaña, tiempo), panel detalle celda

### Descripción

El **Geo Dashboard** es la vista principal: un **mapa** interactivo (Mapbox GL o deck.gl) que muestra el **grid H3** y **capas** (plastic pressure, biodiversity, socioeconomic, priority, coverage). El usuario puede activar/desactivar capas, aplicar **filtros** (región, campaña, ventana temporal daily/weekly/monthly) y al **seleccionar una celda** ver un **panel de detalle** con KPIs, historial e intervenciones asociadas. Los datos provienen de la API (M1) y se cachean con TanStack Query.

### Qué desarrollar

- Integrar **Mapbox GL JS** o **deck.gl** (y librería H3 para geometrías si hace falta). Componente Map que reciba capas activas y filtros (region, campaignId, window), llame a getMapLayers(bbox, window, layer) con la bbox actual del mapa y dibuje las celdas (GeoJSON o tiles) con colores según la métrica de la capa.
- **Controles**: selectores para región, campaña (lista desde API), ventana temporal (daily/weekly/monthly); toggles por capa. Al cambiar filtros, invalidar queries y volver a pedir datos.
- **Panel de detalle**: al hacer clic en una celda (o al seleccionar h3_id), mostrar panel lateral o modal con datos de esa celda (getCellDetail(h3_id) o similar): KPIs, historial de scores, intervenciones en esa celda. Datos desde API.
- Tests E2E: cargar la página del dashboard, comprobar que el mapa se renderiza (o que el contenedor del mapa está presente y tiene canvas/svg); seleccionar una capa y aplicar un filtro; hacer clic en una celda (o simular selección) y comprobar que el panel de detalle muestra contenido (o que se hace la petición de detalle).

### Tests

- **E2E**: cargar /dashboard, esperar a que el mapa esté visible (o el componente Map montado), activar una capa (click en toggle), cambiar filtro de tiempo, hacer click en una celda (o simular con mock de evento), comprobar que aparece el panel de detalle con datos (o que se dispara la petición con el h3_id correcto). Puede usarse Playwright o Cypress.
- Opcional: tests unitarios del componente Map con mocks de datos GeoJSON y de la API.
- Criterio: al menos un test E2E que recorra el flujo de cargar mapa, filtrar y ver detalle de celda.

### Criterios de verificación (entregable completo)

1. El mapa se renderiza y las capas y filtros son operativos (datos cargados desde la API).
2. Al seleccionar una celda, el panel de detalle muestra la información esperada (o la petición de detalle se realiza correctamente); un test E2E lo verifica.

---

## M16.5 — Analytics: rankings, gráficos temporales, comparativas before/after, KPIs

### Descripción

La sección **Analytics** muestra **rankings** (top celdas, top regiones), **gráficos** de evolución temporal de indicadores, **comparativas** before/after por intervención o campaña y **KPIs** agregados por país, región o campaña. Los datos se obtienen de la API (rankings, time series, reportes precalculados); la UI solo presenta y permite filtrar.

### Qué desarrollar

- Páginas o secciones bajo **/analytics**: vista de rankings (tabla o lista con top celdas y top regiones desde getRankings()), gráficos de series temporales (chart library: Recharts, Chart.js, etc.) con datos desde API (endpoint de evolución temporal si existe), vista de comparativa before/after (datos de reporte o endpoint específico), y tarjetas o tabla de KPIs (totales por región/campaña desde API). Usar TanStack Query para cache y estado de carga/error.
- Diseño responsive y accesible (etiquetas, contraste). Documentar en README o en Storybook las vistas disponibles.
- Tests: cargar la página de analytics, mock de API que devuelve rankings y KPIs; comprobar que no hay error de render y que los datos se muestran (texto o números esperados en el DOM). Opcional: test de gráficos (que el componente recibe datos y renderiza sin crash).

### Tests

- Test de integración o E2E: navegar a /analytics, mock de getRankings y getKpis que devuelven datos fijos; comprobar que la tabla o las tarjetas muestran esos datos (assert de texto o de número de filas). Sin mock real de API, al menos test unitario del componente de rankings con props de datos mock que verifique que se renderizan las filas.
- Criterio: las vistas de analytics se cargan sin error y muestran datos cuando la API devuelve respuestas válidas (verificado con mocks o con API de test).

### Criterios de verificación (entregable completo)

1. Las vistas de rankings, gráficos temporales, comparativas y KPIs están implementadas y consumen la API.
2. Un test verifica que con datos mock las vistas renderizan correctamente (sin errores y con contenido esperado).

---

## M16.6 — Operations: formularios y listados campañas e intervenciones; CRUD; selección zonas; estados

### Descripción

La sección **Operations** permite **crear y editar** campañas e intervenciones mediante **formularios**, **listar** con filtros y ver **estados**. Incluye **selección de zonas** (lista de celdas H3 o dibujo en mapa) para asignar a una campaña o intervención. Flujo CRUD completo contra los endpoints /v1/ops (M1).

### Qué desarrollar

- **Listados**: páginas /operations/campaigns y /operations/interventions con tablas o listas (getCampaigns(), getInterventions()) con filtros por estado, fecha, campaña (para intervenciones). Botones crear y editar.
- **Formularios**: crear/editar campaña (objetivos, fechas, zonas), crear/editar intervención (tipo, proveedor, presupuesto, campaña, celdas). Zonas: selector que permita elegir celdas (lista de h3_id desde mapa o multi-select de celdas por región). Validación en cliente (campos requeridos) y envío a POST/PATCH de la API. Tras éxito, invalidar queries y redirigir o cerrar modal.
- **Estados**: mostrar badge o texto del estado (draft, active, closed); transiciones (ej. botón "Cerrar campaña" que llama PATCH con status closed). Tests E2E: crear campaña, editar intervención, listar con filtro y comprobar que los datos aparecen y que los estados se actualizan.

### Tests

- **E2E**: crear una campaña (rellenar formulario, enviar), comprobar que aparece en la lista; editar una intervención (cambiar estado o campo), comprobar que la lista se actualiza; listar intervenciones filtrando por campaña y comprobar que solo se muestran las de esa campaña. Pueden usarse mocks de API para respuestas 201/200.
- Criterio: al menos un flujo E2E de creación y listado (y opcionalmente edición) pasa de forma automatizada.

### Criterios de verificación (entregable completo)

1. El CRUD de campañas e intervenciones está implementado y operativo desde la UI (formularios, listados, filtros y estados).
2. Un test E2E verifica la creación y el listado (y opcionalmente la edición) con datos de prueba.

---

## M16.7 — Reporting: formulario solicitud, polling estado job, descarga cuando listo

### Descripción

El flujo de **reporting** en la UI: 1) **Formulario** para solicitar un reporte (tipo, parámetros: región, campaña, fechas). 2) Al enviar, llamar a la API (POST que crea el job) y recibir **report_id**. 3) **Polling** periódico a GET report status hasta que status sea "completed" o "failed". 4) Cuando **completed**, mostrar **botón o enlace de descarga** (URL firmada que devuelve la API o redirect). Si failed, mostrar mensaje de error.

### Qué desarrollar

- Página o modal **Reporting**: formulario con tipo de reporte (select), región, campaña (opcional), rango de fechas. Al submit, requestReport(params) → recibe report_id; guardar en estado y empezar polling (setInterval o useQuery con refetchInterval) a getReportStatus(report_id). Cuando status === "completed", llamar a getReportDownloadUrl(report_id) y mostrar enlace (a href con url o window.open). Cuando status === "failed", mostrar error. Deshabilitar formulario mientras hay un job en curso o permitir cola de trabajos según diseño.
- Tests E2E: rellenar formulario, enviar; mock de API que devuelve report_id y luego status "pending" y después "completed" y URL de descarga; comprobar que tras "completed" aparece el enlace de descarga (o que se puede hacer click y se abre la URL). Con status "failed", comprobar que se muestra mensaje de error.
- Criterio: el flujo completo (solicitar → polling → descargar o error) está implementado y cubierto por al menos un test E2E o de integración.

### Tests

- **E2E**: solicitar reporte (submit del formulario con mocks), simular respuestas de status pending → completed y URL de descarga; comprobar que el enlace de descarga aparece y que tiene href correcto (o que el click no falla). Opcional: comprobar que con status failed se muestra el mensaje esperado.
- Criterio: el flujo de solicitud, polling y descarga (o manejo de error) está verificado por test automatizado.

### Criterios de verificación (entregable completo)

1. El flujo de solicitud de reporte, polling de estado y descarga (o error) funciona de extremo a extremo.
2. Un test E2E o de integración verifica que con respuestas mock el enlace de descarga se muestra cuando el reporte está listo.

---

## M16.8 — Estado global (Zustand/Redux) y TanStack Query; componentes reutilizables

### Descripción

La aplicación debe usar **estado global** (Zustand o Redux Toolkit) para datos que comparten varias pantallas (usuario, capas activas, filtros del mapa) y **TanStack Query** para datos servidos por la API (cache, refetch, estados loading/error). Los **componentes** de UI (botones, cards, inputs, mapa) deben ser **reutilizables** y estar basados en Tailwind y Radix/Shadcn (o equivalente) para consistencia y accesibilidad.

### Qué desarrollar

- Configurar **Zustand** (o Redux): store con slice de auth (user, token), slice de mapa (activeLayers, filters) si se comparten entre vistas. Configurar **TanStack Query** (QueryClient, default staleTime/cacheTime) y usar useQuery/useMutation en los componentes que consumen la API.
- Crear o usar **componentes reutilizables**: Button, Card, Input, Select, Modal, DataTable; documentar en Storybook o en README. Asegurar que los componentes de formulario y navegación son accesibles (labels, roles, focus).
- Tests de componentes: render de un componente con props mock; assert de que no hay errores y de que el contenido esperado está en el DOM. Test de que al cambiar filtros en el store (Zustand) el componente que los usa se actualiza (si se usa subscription).
- Criterio: la arquitectura de estado (global + TanStack Query) está aplicada de forma coherente y hay al menos un conjunto de componentes reutilizables documentados o evidentes.

### Tests

- Tests unitarios de componentes (render con props, interacción con userEvent) y de hooks que usan TanStack Query (con QueryClientProvider y mocks de la API). Revisión de que no hay duplicación de lógica de fetch fuera de TanStack Query en las pantallas principales.
- Criterio: la suite de tests incluye componentes y hooks; los tests pasan y el uso de estado global y cache es consistente.

### Criterios de verificación (entregable completo)

1. El estado global (Zustand/Redux) y TanStack Query están configurados y se usan en las vistas principales; el cache y la coherencia de datos son correctos.
2. Existen componentes reutilizables (documentados o en Storybook) y tests de al menos algunos de ellos.

---

## M16.9 — Tests E2E: login, mapa, una operación CRUD, solicitud reporte; accesibilidad básica

### Descripción

La suite **E2E** debe cubrir los flujos críticos: **login** (o flujo de auth), **mapa** (cargar dashboard, interacción con capas/filtros o detalle de celda), **una operación CRUD** (crear campaña o intervención y verla en listado), **solicitud de reporte** (formulario, polling, descarga o error). Además, debe haber **criterios de accesibilidad** básicos (documentados o automatizados con axe o similar): labels en formularios, contraste, navegación por teclado.

### Qué desarrollar

- Configurar **Playwright** o **Cypress**; tests E2E que: 1) Login: navegar a login, completar flujo (o mock de callback), verificar que se redirige a dashboard o que una petición autenticada funciona. 2) Mapa: ir a dashboard, esperar carga del mapa, activar capa o filtrar, opcionalmente hacer click en celda y ver panel. 3) CRUD: ir a operations, crear campaña con datos mínimos, comprobar que aparece en la lista. 4) Reporte: ir a reporting, solicitar reporte (con mocks de API que devuelvan report_id y luego completed + URL), comprobar que aparece enlace de descarga.
- **Accesibilidad**: ejecutar axe-core (o eslint-plugin-jsx-a11y) en los componentes o en las páginas; corregir errores críticos (missing labels, low contrast). Documentar en README o en CONTRIBUTING que los nuevos componentes deben cumplir criterios básicos de a11y.
- Los tests E2E deben poder ejecutarse en CI (con navegador headless y API mockeada o con backend de test); tiempo de ejecución razonable (< 10 min).

### Tests

- Suite E2E que incluya: login (o auth flow), carga del mapa e interacción básica, creación de campaña o intervención y listado, solicitud de reporte y comprobación de descarga o mensaje. Todos los tests pasan en la configuración de CI.
- Opcional: integración de axe en el pipeline (test que ejecute axe en la página principal y falle si hay violaciones críticas); o revisión manual documentada de criterios a11y.
- Criterio: los cuatro flujos (login, mapa, CRUD, reporte) están cubiertos por al menos un test E2E cada uno y la suite pasa en CI; los criterios de accesibilidad están documentados o automatizados.

### Criterios de verificación (entregable completo)

1. La suite E2E cubre login, mapa, una operación CRUD y solicitud de reporte y se ejecuta en CI con éxito.
2. Existen criterios de accesibilidad documentados o verificados con herramienta (axe); los errores críticos conocidos están corregidos o documentados.

---

## M16.10 — Docker para build y despliegue

### Descripción

La aplicación debe poder **construirse** y **desplegarse** con **Docker**: Dockerfile que instale dependencias, ejecute build de Next.js (export estático o imagen con Node para SSR) y exponga el servicio. Así se puede desplegar en cualquier entorno que soporte contenedores (ECS, Kubernetes, Cloud Run) o ejecutar localmente con docker run. Opcional: smoke test en el entorno desplegado (health o carga de la página principal).

### Qué desarrollar

- **Dockerfile**: multi-stage si se desea (stage de build con npm run build, stage final con solo los artefactos y servidor). Para Next.js estático: next export y servir con nginx o con node. Para SSR: copiar .next y node_modules (o solo producción) y CMD ["npm", "start"]. Variables de entorno (NEXT_PUBLIC_*) deben pasarse en build time o en runtime según Next.js; documentar en README.
- **docker-compose.yml** opcional: servicio ui que hace build desde el Dockerfile y expone puerto 3000; variables de entorno desde .env para apuntar a API y Auth de desarrollo. README: cómo construir (docker build -t blue-resilience-ui .) y ejecutar (docker run -p 3000:3000 -e NEXT_PUBLIC_API_URL=... blue-resilience-ui).
- Test: **docker build** del repositorio termina sin error. Opcional: después del build, docker run y curl a http://localhost:3000 (o a la ruta de health si existe) y comprobar 200; o test de smoke en pipeline que despliegue en entorno efímero y cargue la página.

### Tests

- **CI**: paso que ejecuta docker build -t blue-resilience-ui . en el directorio del frontend; el build termina con éxito (exit 0). Opcional: docker run y petición HTTP a la raíz o a /health que devuelva 200.
- Documentación: README o docs de despliegue describen cómo construir la imagen y qué variables de entorno son necesarias en runtime.
- Criterio: la imagen Docker se construye correctamente y, si se ejecuta, la aplicación responde (o las instrucciones de despliegue están documentadas).

### Criterios de verificación (entregable completo)

1. El Dockerfile (y opcionalmente docker-compose) está presente y documentado; docker build termina sin error.
2. Opcional: un smoke test verifica que la aplicación responde en el contenedor o en el entorno desplegado.
