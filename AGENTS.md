# AGENTS.md — Hackathon 3 · Arquitectura de Software

> Guía para cualquier IA (Claude, Copilot, Cursor…) que use alguien del equipo. Lee también el `AGENTS.md` de la carpeta donde trabajes.
> **Estado:** esqueleto GENÉRICO (M1–M6, entidad de ejemplo `Registro`). Al llegar el kata se renombran dominio, servicios y pantallas.

## Qué es
Sistema de **microservicios orientado a eventos** para el kata de la hackathon: 6 servicios NestJS (una BD por servicio), comunicación por **Kafka (Redpanda)** con **Plan B HTTP**, y un front Next.js que actúa de **API Gateway** y tiene el **Panel de analítica** como inicio.

## Arquitectura

```
                    Navegador (solo llama a /api/mN/*)
                                 │
                ┌────────────────▼─────────────────┐
                │ apps/web · Next.js 15  :3000     │  Panel de analítica (agrega GET /stats)
                │ API Gateway (rewrites)           │  Ingreso por rol (simulado)
                └─┬──────┬──────┬──────┬──────┬──┬─┘
                  │      │      │      │      │  │   HTTP
          ┌───────▼┐ ┌───▼───┐ ┌▼──────┐ ┌────▼┐ ┌▼────┐ ┌─────┐
          │ M1 3001│ │M2 3002│ │M3 3003│ │M4   │ │M5   │ │M6   │
          │Central │ │       │ │       │ │3004 │ │3005 │ │3006 │
          └─┬──────┘ └──▲────┘ └─┬─────┘ └─▲───┘ └─▲───┘ └─▲───┘
            │ publica    │consume  │publica  │        │       │
            ▼            │         ▼         │        │       │
     ┌──────────────────────────────────────────────────────────────┐
     │ Redpanda (Kafka API) :9092 · topics modulo1.* → M2, M4       │
     │                               modulo3.* → M5, M6             │
     │ Plan B: POST /eventos directo al servicio consumidor          │
     └──────────────────────────────────────────────────────────────┘
     Postgres 16 :5433 → db_modulo1 … db_modulo6 (una por servicio, nunca compartida)
```

## Stack
- **Front/Gateway:** Next.js 15 (App Router) · React 19 · TypeScript · Tailwind v4 · shadcn/ui (base-ui) · recharts · sonner · react-hook-form + zod.
- **Back:** NestJS 10 · Prisma 5 · class-validator · Swagger `/docs` · kafkajs.
- **Infra:** Docker Compose (Postgres 16 + Redpanda). Servicios y front corren local con hot reload; perfil `full` para demo containerizada.

## Dueños por carpeta

| Carpeta / archivo | Dueño |
|---|---|
| `docker-compose.yml`, `docker/`, `contracts/`, `apps/web/next.config.ts`, `apps/web/lib/modules.ts`, `apps/web/lib/types.ts`, `apps/web/app/layout.tsx`, `apps/web/app/globals.css`, favicon, `components/layout/` | **Axl** |
| `apps/web/app/page.tsx` (Panel de analítica), `apps/web/app/ingresar/`, `apps/web/lib/rol.ts` | **Luciana** |
| `apps/web/app/modulo2`, `modulo3`, `modulo5` | **Luciana** |
| `apps/web/app/modulo1`, `modulo4`, `modulo6` | **Axl** |
| `services/ms-modulo1`, `ms-modulo4` | **Jean** |
| `services/ms-modulo2`, `ms-modulo5` | **Laura** |
| `services/ms-modulo3`, `ms-modulo6` | **Elias** |
| `docs/` informe técnico (secuencia, modelo de datos) | **Elias** · C4/ADR/despliegue: **Axl** · gestión: **Luciana** |
| `services/ms-template` | Nadie (referencia) |

## Dominio del kata

| Módulo | Nombre real | MVP | Entidad principal | Regla clave | Evento |
|---|---|---|---|---|---|
| M1 | *(por definir)* | 1 | — | — | `modulo1.*` |
| M2 | | 1 | | | consume `modulo1.*` |
| M3 | | 2 | | | `modulo3.*` |
| M4 | | 3 | | | consume `modulo1.*` |
| M5 | | 3 | | | consume `modulo3.*` |
| M6 | | 4 | | | consume `modulo3.*` |

## Comandos

```powershell
.\scripts\docker-pull.ps1          # el día anterior
.\scripts\dev-all.ps1              # BD → db:setup → servicios → front
.\scripts\dev-all.ps1 -PlanB       # sin Kafka
npm run smoke                      # desde la raíz
cd apps/web; npm run build         # verificación del front
```

## Reglas (obligatorias para la IA)
1. Trabaja **solo en la carpeta del dueño** que te está usando. Archivos compartidos (docker, `modules.ts`, `types.ts`, `next.config.ts`, `globals.css`, favicon, layout, contratos) **solo Axl**.
2. **No instales dependencias nuevas** sin confirmación (la única acordada en back es `kafkajs`).
3. **Respeta el contrato** (`contracts/moduloX.md`); cambios se acuerdan con Axl. `/stats` con el shape EXACTO.
4. **No commit/push/merge** salvo pedido explícito. Solo Axl mergea a `main`; cada uno en su rama `feat/<persona>-<modulo>`.
5. **Reglas de negocio en el backend.** El front solo las muestra (Alert, botón deshabilitado, toast con el mensaje del back).
6. **Baja lógica** (`activo=false`), nunca DELETE físico.
7. Entre servicios **solo HTTP o eventos**. Nunca leer la BD de otro servicio.
8. Antes de terminar: el servicio arranca (`npm run start:dev`) y el front compila (`npm run build`).
9. Todo en **español**, siguiendo el estilo existente.
10. **Cambios pequeños** y PRs frecuentes (antes del PR: `git merge origin/main`).
