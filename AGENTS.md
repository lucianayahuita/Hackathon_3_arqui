# AGENTS.md — NeoLend Financial Corp. · Hackathon Final de Arquitectura de Software

> Guía para cualquier IA (Claude, Copilot, Cursor…) que use alguien del equipo. Lee también el `AGENTS.md` de la carpeta donde trabajes y el plan del día: `PLAN_HACKATHON.md`.
> **Estado:** el esqueleto todavía usa la entidad de ejemplo `Registro`; cada dueño la reemplaza por las entidades reales de su contrato (`contracts/moduloN.md`).

## Qué es
**Plataforma FinTech de Crédito Digital** para NeoLend: evalúa riesgo con datos alternativos, otorga créditos en minutos y gestiona la cartera en tiempo real.
6 microservicios NestJS (una BD por servicio), comunicación por **Kafka (Redpanda)** con **Plan B HTTP**, y un front Next.js que es también el **API Gateway**, con el **Panel de analítica** como inicio.

## Arquitectura

```
          Solicitante · Analista · Cobranza · Inversionista · Superintendencia · Comercio · Admin
                                 │  (rol simulado → cabeceras x-rol / x-usuario)
                ┌────────────────▼─────────────────┐
                │ apps/web · Next.js 15   :3000    │  Panel de analítica (agrega GET /stats)
                │ API Gateway (rewrites /api/mN)   │  Ingreso por rol
                └─┬──────┬──────┬──────┬──────┬──┬─┘
                  │ HTTP │      │      │      │  │
  ┌───────────────▼─┐ ┌──▼──────────┐ ┌▼────────────┐ ┌▼───────────┐ ┌▼─────────────┐ ┌▼──────────────┐
  │ M1 Créditos     │ │ M2 Scoring  │ │ M3 Desembol.│ │ M4 Cobranza│ │ M5 Inversion.│ │ M6 Identidad, │
  │ CQRS + Event    │ │ blue/green  │ │ billetera,  │ │ cuotas,    │ │ read model:  │ │ Fraude y      │
  │ Sourcing + firma│ │ SHAP · CB   │ │ cuenta,     │ │ mora,      │ │ TIR, mora,   │ │ Educación     │
  │ :3001           │ │ :3002       │ │ corresp.    │ │ acuerdos   │ │ flujo :3005  │ │ :3006         │
  └──────┬──────────┘ └──┬────┬─────┘ │ :3003       │ │ :3004      │ └──────────────┘ └───────────────┘
         │               │    │       └─────────────┘ └────────────┘
         │               │    └── SOAP (simulado, 8–15 s) ── Buró de crédito  [circuit breaker + caché + 10 req/s]
  ┌──────▼───────────────▼──────────────────────────────────────────────────────────────────────────┐
  │ Redpanda (Kafka API) :9092                                                                       │
  │ creditos.* → M2, M3, M5, M6 · scoring.* → M1 · desembolsos.* → M1, M4, M5                         │
  │ cobranza.* → M1, M5 · fraude.* / educacion.* → M1, M2                                             │
  │ Plan B: el mismo sobre por POST /eventos directo al consumidor                                   │
  └──────────────────────────────────────────────────────────────────────────────────────────────────┘
  Postgres 16 :5433 → db_modulo1 … db_modulo6 (una por servicio, nunca compartida)
```

## Stack
- **Front/Gateway:** Next.js 15 (App Router) · React 19 · TypeScript · Tailwind v4 · shadcn/ui (base-ui) · recharts · sonner · react-hook-form + zod.
- **Back:** NestJS 10 · Prisma 5 · class-validator · Swagger `/docs` · kafkajs · `crypto` nativo de Node (AES-256-GCM, SHA-256, Ed25519).
- **Infra:** Docker Compose (Postgres 16 + Redpanda). Servicios y front corren local con hot reload; perfil `full` para demo containerizada.

## Dueños por carpeta

| Carpeta / archivo | Dueño |
|---|---|
| `docker-compose.yml`, `docker/`, `contracts/`, `apps/web/next.config.ts`, `apps/web/lib/modules.ts`, `lib/types.ts`, `lib/mocks.ts`, `lib/api.ts`, `lib/use-api.ts`, `app/layout.tsx`, `app/globals.css`, favicon, `components/layout/` | **Axl** |
| `apps/web/app/page.tsx` (Panel de analítica), `app/ingresar/`, `lib/rol.ts` | **Luciana** |
| `apps/web/app/modulo2` (Scoring), `modulo3` (Desembolsos), `modulo5` (Inversionistas), `modulo1/auditoria` (Auditoría regulatoria) | **Luciana** |
| `apps/web/app/modulo1` (Créditos, salvo `auditoria/`), `modulo4` (Cobranza), `modulo6` (Fraude y Educación) | **Axl** |
| `services/ms-modulo1` (Créditos), `ms-modulo4` (Cobranza) | **Jean** |
| `services/ms-modulo2` (Scoring), `ms-modulo5` (Inversionistas) | **Laura** |
| `services/ms-modulo3` (Desembolsos), `ms-modulo6` (Identidad, Fraude y Educación) | **Elias** |
| `docs/` fase de ejecución (por microservicio: endpoints, reglas, eventos, evidencias, pruebas) | **Elias** · diseño (C4, ADR, despliegue, pipeline de scoring, esquema ES, circuit breaker): **Axl** · gestión: **Luciana** |
| `services/ms-template` | Nadie (referencia) |

## Dominio del kata

| Módulo | Nombre real | MVP | Entidades principales | Regla clave (backend) | Publica |
|---|---|---|---|---|---|
| M1 | Servicio de Créditos | 1 y 4 | `EventoCredito` (event store), `SolicitudVista`, `CreditoVista` | ≤ USD 500 y score ≥ 650 sin fraude → aprobación automática; > 500 → revisión manual; solo `ANALISTA` resuelve revisiones; eventos con hash encadenado + firma | `creditos.*` |
| M2 | Motor de Scoring | 1 | `ModeloScoring` (ranura azul/verde), `FuenteAlternativa`, `CacheBuro`, `DecisionScore` | Score 300–850 explicable (SHAP); circuit breaker al buró; solo `ADMIN` activa modelos; cambio de modelo sin downtime | `scoring.*` |
| M3 | Servicio de Desembolsos | 2 | `Desembolso`, `IntentoDesembolso` | Solo créditos aprobados; un desembolso por crédito (idempotente); reintento con canal alterno | `desembolsos.*` |
| M4 | Servicio de Cobranza | 2 | `PlanPago`, `Cuota`, `Pago`, `Gestion`, `Acuerdo` | Mora por días de atraso; recordatorios por canal; reestructuración solo con mora y rol `COBRANZA` | `cobranza.*` |
| M5 | Portal de Inversionistas | 3 | `Fondo`, `PosicionCredito`, `MetricaSnapshot` | Cada inversionista ve solo su fondo; métricas recalculadas al consumir eventos | — |
| M6 | Identidad, Fraude y Educación | 3 | `IdentidadRobada`, `VerificacionFraude`, `Curso`, `ProgresoCurso` | Biometría procesada localmente (data residency); riesgo ALTO bloquea el crédito; curso completado → bono de score y de tasa | `fraude.*`, `educacion.*` |

**Roles (`x-rol`):** `SOLICITANTE`, `ANALISTA`, `COBRANZA`, `INVERSIONISTA`, `SUPERINTENDENCIA`, `COMERCIO`, `ADMIN`. La autenticación es simulada (límite del prototipo); la **autorización se valida en el backend** con `@Roles(...)` → 403.

## Comandos

```powershell
.\scripts\dev-all.ps1              # BD → db:setup → servicios → front
.\scripts\dev-all.ps1 -PlanB       # sin Kafka
npm run smoke                      # desde la raíz
cd apps/web; npm run build         # verificación del front
```

## Reglas (obligatorias para la IA)
1. Trabaja **solo en la carpeta del dueño** que te está usando. Archivos compartidos (docker, `modules.ts`, `types.ts`, `mocks.ts`, `next.config.ts`, `globals.css`, favicon, layout, contratos) **solo Axl**.
2. **No instales dependencias nuevas** sin confirmación. La única acordada en back es `kafkajs`; cifrado y firma con `crypto` nativo.
3. **Respeta el contrato** (`contracts/moduloN.md`); cambios se acuerdan con Axl. `/stats` con el shape EXACTO.
4. **No commit/push/merge** salvo pedido explícito. Solo Axl mergea a `main`; cada uno en su rama `feat/<persona>-<modulo>`.
5. **Reglas de negocio en el backend** (incluidos los permisos por rol). El front solo las muestra (Alert, botón deshabilitado, toast con el mensaje del back).
6. **Baja lógica** (`activo=false`), nunca DELETE físico. En M1 los eventos **nunca** se modifican ni borran (append-only).
7. Entre servicios **solo HTTP o eventos**. Nunca leer la BD de otro servicio.
8. Antes de terminar: el servicio arranca (`npm run start:dev`) y el front compila (`npm run build`).
9. Todo en **español**, siguiendo el estilo existente.
10. **Cambios pequeños** y PRs frecuentes (antes del PR: `git merge origin/main`).
11. Datos sensibles (documento, biometría, cuentas) **cifrados con AES-256-GCM** y nunca enviados a servicios externos.
