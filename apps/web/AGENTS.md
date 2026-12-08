# AGENTS.md — apps/web (Front + API Gateway) · NeoLend

> Lee también el `AGENTS.md` de la raíz. Front **solo Luciana y Axl**.

## Dueños por archivo / pantalla

| Archivo / pantalla | Dueño |
|---|---|
| Setup (`package.json`, `components.json`, `components/ui/*` shadcn — **no tocar**) | Axl |
| `next.config.ts` (gateway), `app/layout.tsx`, `app/globals.css` (paleta financiera), favicon, `components/layout/app-shell.tsx` | Axl |
| `lib/modules.ts` (NeoLend, títulos, iconos), `lib/types.ts`, `lib/mocks.ts`, `lib/api.ts`, `lib/use-api.ts` | Axl (Luciana propone cambios) |
| `app/page.tsx` — **Panel de analítica** (inicio) | **Luciana** |
| `app/ingresar/page.tsx` — ingreso por rol, `lib/rol.ts` (7 roles) | **Luciana** |
| `app/modulo2` — **Scoring**: detalle SHAP, estado del circuit breaker del buró, modelos azul/verde | **Luciana** |
| `app/modulo3` — **Desembolsos**: lista por canal, estado, reintentos | **Luciana** |
| `app/modulo5` — **Portal de Inversionistas**: TIR, morosidad por segmento, flujo proyectado, exposición | **Luciana** |
| `app/modulo1/auditoria` — **Auditoría regulatoria** (MVP 4): traza por crédito + verificación de firma | **Luciana** |
| `app/modulo1` — **Créditos**: asistente de solicitud (< 3 min), mis créditos, bandeja de revisión manual | **Axl** |
| `app/modulo4` — **Cobranza**: cartera en mora, gestiones, acuerdos, reestructuración | **Axl** |
| `app/modulo6` — **Fraude y Educación**: alertas de fraude, cursos gamificados, bonificaciones | **Axl** |
| `components/shared/*`, `components/widgets/*` | Compartidos: avisar antes de cambiar una firma |

## Roles y pantallas visibles (`lib/rol.ts`)

| Rol | Rutas |
|---|---|
| `SOLICITANTE` | `/modulo1` (solicitar, mis créditos), `/modulo6` (cursos) |
| `ANALISTA` | `/`, `/modulo1`, `/modulo2`, `/modulo3`, `/modulo6` |
| `COBRANZA` | `/`, `/modulo4` |
| `INVERSIONISTA` | `/modulo5` |
| `SUPERINTENDENCIA` | `/`, `/modulo1/auditoria`, `/modulo2` (lectura), `/modulo5` |
| `COMERCIO` | `/modulo1` (solicitud en punto de venta) |
| `ADMIN` | todas |

Al entrar, cada rol va a su primera ruta permitida. `api.ts` envía `x-rol` y `x-usuario` en cada llamada; el backend responde 403 si no corresponde (el toast muestra el mensaje).

## Patrones (obligatorios)
- **Datos:** `const { data, loading, isMock, reload } = useApi<T>("m2", "/ruta", MOCKS.m2.x)`. Mientras `loading` → `<TableSkeleton/>` / `<Skeleton/>` (nunca el mock de pasada). Si `isMock` → `<DataSourceBadge isMock />` + `Alert` de servicio sin conexión.
- **Mutaciones:** `await api.post("m1", "/solicitudes", body)` en `try/catch`; el toast de error lo pone `api.ts`; tú pones `toast.success`.
- **Vacío:** `<EmptyState titulo descripcion />`.
- **Regla visible:** el front **muestra** la regla (ej. "Montos > USD 500 pasan a revisión manual", botón "Aprobar" deshabilitado si no eres analista), pero la **valida el backend**.
- **Tiempo real:** el portal de inversionistas y la bandeja del analista hacen `reload()` cada 5 s (`setInterval`), sin dependencias nuevas.
- **Widgets** (`@/components/widgets`): `KpiCard`, `BarChartCard`, `DonutChartCard`, `ProgressKpi`, `EstadoBadge`, `DataSourceBadge`, `ModoChip`, `ServiceHealthCard`. Nuevos reutilizables (ej. `ScoreGauge`, `ShapBars`, `CircuitBreakerBadge`, `FirmaBadge`) **van aquí**.
- **Formularios:** react-hook-form + zod (ver `components/shared/modulo-base.tsx`).
- **shadcn aquí es base-ui:** para componer usa la prop `render`, no `asChild`.
- **Gateway:** el navegador nunca llama a `localhost:300N`; siempre `/api/mN/...`.
- **Moneda:** montos en USD (`Intl.NumberFormat("es-BO", { style: "currency", currency: "USD" })`).

## Tareas — Luciana
- [ ] `lib/rol.ts` con los 7 roles, usuarios demo y rutas; ingreso por rol con imagen `public/ingreso.jpg`.
- [ ] Panel de analítica: solicitudes del día, % aprobación automática, tiempo medio de decisión, monto desembolsado, morosidad, estado del buró, servicios en línea.
- [ ] Scoring (M2): score + banda, barras SHAP por variable, estado del circuit breaker, ranuras azul/verde.
- [ ] Desembolsos (M3), Portal de Inversionistas (M5), Auditoría regulatoria (`/modulo1/auditoria`).
- [ ] Capturas de evidencia de cada MVP para el informe.

## Tareas — Axl
- [ ] `modules.ts` (NeoLend, iconos), paleta en `globals.css`, favicon; tipos + mocks alineados a los contratos (y luego a la respuesta real).
- [ ] `api.ts`: cabeceras `x-rol` / `x-usuario`.
- [ ] Créditos (M1): asistente de solicitud (documento → monto/plazo → resultado en vivo), mis créditos, bandeja de revisión manual con evidencia.
- [ ] Cobranza (M4), Fraude y Educación (M6).
- [ ] Merge de PRs + `npm run build` en `main` tras cada merge.
