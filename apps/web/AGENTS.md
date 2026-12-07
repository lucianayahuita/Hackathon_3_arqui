# AGENTS.md — apps/web (Front + API Gateway)

> Lee también el `AGENTS.md` de la raíz. Front **solo Luciana y Axl**.

## Dueños por archivo

| Archivo / pantalla | Dueño |
|---|---|
| Setup (package.json, `components.json`, `components/ui/*` shadcn — **no tocar**) | Axl |
| `next.config.ts` (gateway), `app/layout.tsx`, `app/globals.css` (paleta/tema), favicon, `components/layout/app-shell.tsx` | Axl |
| `lib/modules.ts` (nombre del sistema, títulos, iconos), `lib/types.ts`, `lib/mocks.ts` | Axl (Luciana propone cambios) |
| `lib/api.ts`, `lib/use-api.ts` | Axl |
| `app/page.tsx` — **Panel de analítica** (inicio) | **Luciana** |
| `app/ingresar/page.tsx` — ingreso por rol, `lib/rol.ts` | **Luciana** |
| `app/modulo2`, `app/modulo3`, `app/modulo5` | **Luciana** |
| `app/modulo1`, `app/modulo4`, `app/modulo6` | **Axl** |
| `components/shared/*`, `components/widgets/*` | Compartidos: se avisa antes de cambiar una firma |

## Patrones (obligatorios)
- **Datos:** `const { data, loading, isMock, reload } = useApi<T>("m2", "/ruta", MOCKS.m2.x)`. Mientras `loading` → `<TableSkeleton/>` / `<Skeleton/>` (nunca mostrar el mock de pasada). Si `isMock` → `<DataSourceBadge isMock />` + `Alert` de servicio sin conexión.
- **Mutaciones:** `await api.post("m2", "/ruta", body)` dentro de `try/catch`; el toast de error lo pone `api.ts` con el `message` del backend; tú pones `toast.success`.
- **Vacío:** `<EmptyState titulo descripcion />`.
- **Regla visible:** el front **muestra** la regla (Alert, botón `disabled` con `title` explicando), pero la **valida el backend**.
- **Widgets** (`@/components/widgets`): `KpiCard`, `BarChartCard`, `DonutChartCard`, `ProgressKpi`, `EstadoBadge`, `DataSourceBadge`, `ModoChip`, `ServiceHealthCard`. Si creas un chip/badge reutilizable, **va aquí** (no dentro de tu página).
- **Formularios:** react-hook-form + zod (ver `components/shared/modulo-base.tsx`).
- **shadcn aquí es base-ui:** para componer usa la prop `render`, no `asChild`.
- **Roles:** `useRol()`, `puedeVer(rol, href)`. El sidebar ya filtra; la pantalla `/ingresar` se dibuja `fixed inset-0 z-50` encima del layout.
- **Gateway:** el navegador nunca llama a `localhost:300X`; siempre `/api/mX/...`.

## Cómo arrancar una pantalla real
1. Copia lo que necesites de `components/shared/modulo-base.tsx` a `app/moduloX/page.tsx` (o componentes en `app/moduloX/_components/`).
2. Pide a Axl los tipos en `lib/types.ts` y el mock en `lib/mocks.ts` (o propón el diff).
3. Funciona primero con mock → luego con el servicio real → verifica `npm run build`.

## Tareas — Luciana
- [ ] Panel de analítica: KPIs y gráficos con los `/stats` reales del kata (ajustar al shape real).
- [ ] Ingreso por rol: roles reales del kata en `lib/rol.ts` + imagen `public/ingreso.jpg`.
- [ ] Pantallas M2, M3, M5 conectadas (toasts, vacío, regla visible).
- [ ] Capturas para el informe.

## Tareas — Axl
- [ ] Nombre del sistema, módulos e iconos en `lib/modules.ts`; paleta en `globals.css`; favicon.
- [ ] Tipos + mocks de todos los servicios alineados al contrato (y luego a la respuesta real).
- [ ] Pantallas M1, M4, M6.
- [ ] Merge de PRs + `npm run build` en `main` tras cada merge.
