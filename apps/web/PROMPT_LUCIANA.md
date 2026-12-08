# Instrucciones para el Agente de Frontend (Luciana) — NeoLend

Antes de crear o editar cualquier pantalla en `apps/web`, lee obligatoriamente estos archivos del repositorio:

1. `apps/web/DESIGN_NEOLEND.md` — guía visual, paleta, tipografía y reglas de diseño de NeoLend.
2. `apps/web/AGENTS.md` — rutas asignadas a Luciana y patrones obligatorios.
3. `apps/web/components/widgets/index.tsx` — widgets FinTech compartidos disponibles.
4. `apps/web/lib/types.ts` y `apps/web/lib/mocks.ts` — tipos reales y `MOCKS_NEOLEND`.

## Reglas estrictas de consistencia visual (obligatorias)

- **Alcance de archivos:** Trabaja **solo** en los archivos asignados a Luciana:
  - `apps/web/app/page.tsx` (Panel de analítica)
  - `apps/web/app/ingresar/` y `apps/web/lib/rol.ts` (Ingreso por rol — 7 roles)
  - `apps/web/app/modulo2/` (Motor de Scoring: SHAP, Circuit Breaker, modelos azul/verde)
  - `apps/web/app/modulo3/` (Desembolsos: canales, estados, reintentos)
  - `apps/web/app/modulo5/` (Portal de Inversionistas: TIR, morosidad, flujo, exposición)
  - `apps/web/app/modulo1/auditoria/` (Auditoría regulatoria MVP 4: traza + firma Ed25519)
- **No modificar archivos compartidos de Axl:** No tocar `globals.css`, `layout.tsx`, `app-shell.tsx`, `modules.ts`, `types.ts`, `mocks.ts`, `api.ts`, `next.config.ts` ni `components/ui/*`.
- **Paleta y tipografía:** Usar únicamente los tokens semánticos del tema (`bg-background`, `bg-card`, `border-border`, `text-foreground`, `text-muted-foreground`, `text-primary`, `chart-1..5`). Usar `tabular-nums` en montos USD, scores (`300–850`), porcentajes y tiempos en ms, y `font-mono` solo para hashes SHA-256, firmas Ed25519, puertos y códigos de retiro. No inventar colores hex ni sombras pesadas.
- **Widgets reutilizables (`@/components/widgets`):** Reutilizar `ScoreGauge`, `ShapBars`, `CircuitBreakerBadge`, `FirmaBadge`, `BandaBadge`, `RiesgoBadge`, `EstadoBadge`, `DataSourceBadge`, `ModoChip`, `BarChartCard`, `DonutChartCard`, `ProgressKpi`, `ServiceHealthCard` y `formatUsd`.
- **Evitar diseño genérico de IA:**
  - Abrir cada pantalla directamente con el `<h1>` (sin kickers/eyebrows en mayúsculas arriba).
  - Sin texto con degradado, sin bordes de un solo lado (`border-l-4`) en tarjetas redondeadas y sin emojis como iconos (usar `lucide-react`).
  - Transiciones específicas y rápidas (`transition-colors duration-150`, nunca `transition-all`).
- **Datos y estados:**
  - Usar `useApi` con `MOCKS_NEOLEND` como fallback (`<TableSkeleton />` / `<Skeleton />` mientras `loading`, `<DataSourceBadge isMock />` si `isMock`, `<EmptyState />` cuando no haya datos).
  - En vistas en tiempo real (Inversionistas / Panel), refrescar con `setInterval(reload, 5000)`.
  - Recordar que `shadcn` aquí usa `base-ui` (usar prop `render`, no `asChild`).
- **Verificación:** Al terminar cada pantalla, ejecutar `npm run build` dentro de `apps/web` y comprobar que compile sin errores.
