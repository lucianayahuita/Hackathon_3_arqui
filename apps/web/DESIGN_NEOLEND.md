# Guía de Diseño Frontend — NeoLend Financial Corp.

> Referencia compartida para **Axl** (`modulo1`, `modulo4`, `modulo6`) y **Luciana** (`page.tsx`, `ingresar`, `modulo2`, `modulo3`, `modulo5`, `modulo1/auditoria`).
> Definida con las 3 skills (`ui-ux-pro-max` · `gemini-frontend-design` · `impeccable`).

## 1. Identidad Visual (Tokens en `app/globals.css`)
- **Canvas:** Alabastro (`bg-background`) con tarjetas blancas (`bg-card`) separadas por borde limpio `border-border` (sin sombras pesadas ni *ghost cards*).
- **Sidebar:** Navy institucional oscuro (`bg-sidebar`) con ítem activo en esmeralda (`bg-sidebar-primary`).
- **Acento principal:** Esmeralda FinTech (`--primary`, contraste WCAG AA ≥ 5:1 con texto blanco).
- **Gráficos:** `--chart-1` (esmeralda), `--chart-2` (azul océano), `--chart-3` (ámbar), `--chart-4` (coral), `--chart-5` (índigo).
- **Tipografía (`app/layout.tsx`):**
  - `Plus Jakarta Sans` (`font-sans`) para toda la interfaz.
  - `IBM Plex Mono` (`font-mono`) **solo** para hashes SHA-256, firmas Ed25519, puertos y códigos de retiro.
  - Usar siempre `tabular-nums` en montos USD, scores (`300–850`), porcentajes y tiempos en ms.

## 2. Reglas de Craft (Evitar UI genérica de IA)
- Abrir cada pantalla **directamente con el `<h1>` del módulo** (sin kickers/eyebrows en mayúsculas arriba del título).
- Sin texto con degradado, sin bordes de un solo lado (`border-l-4`) en tarjetas redondeadas, sin emojis como iconos (solo `lucide-react`).
- Transiciones rápidas y específicas (`transition-colors duration-150`, nunca `transition-all`).
- Reglas de negocio visibles junto al control (ej. *"Montos > USD 500 pasan a revisión manual"*), pero siempre validadas en backend (`api.ts` envía `x-rol` y `x-usuario` automáticamente).

## 3. Widgets compartidos (`@/components/widgets`)
Importar directamente en cualquier pantalla:
- **Generales:** `BarChartCard`, `DonutChartCard`, `ProgressKpi`, `EstadoBadge` *(soporta todos los estados NeoLend)*, `DataSourceBadge`, `ModoChip`, `ServiceHealthCard`, `formatUsd(monto)`.
- **Específicos NeoLend:**
  - `ScoreGauge` (`score`, `banda`, `duracionMs?`) — arco calibrado `300–850` con umbral en `650`.
  - `ShapBars` (`items: ShapItem[]`) — barras divergentes de explicabilidad SHAP.
  - `CircuitBreakerBadge` (`estado`, `fallos?`, `cacheHits?`) — estado del buró IBM Z.
  - `FirmaBadge` (`valido`, `hash?`, `firma?`) — verificación criptográfica Ed25519 (MVP 4).
  - `BandaBadge` (`banda`) y `RiesgoBadge` (`riesgo`).

## 4. Patrón de Datos con Mocks (`lib/mocks.ts`)
Usar `useApi` pasando `MOCKS_NEOLEND.mN.*` como fallback para construir toda la UI aunque el microservicio aún no esté corriendo:
```tsx
const { data, loading, isMock, reload } = useApi("m2", "/scores", MOCKS_NEOLEND.m2.decisiones);
```
- Mientras `loading`: mostrar `<TableSkeleton />` o `<Skeleton />`.
- Si `isMock`: mostrar `<DataSourceBadge isMock />` en el encabezado.
- En vistas en tiempo real (Inversionistas / Bandeja Analista): `setInterval(reload, 5000)`.
