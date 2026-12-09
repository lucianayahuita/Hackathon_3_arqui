# NeoLend Financial Corp. — Hackathon 3 · Arquitectura de Software

Plataforma FinTech de **Crédito Digital con Scoring Alternativo** construida con **microservicios orientados a eventos**:
6 servicios NestJS (Database per Service en PostgreSQL 16) + Redpanda (Kafka) con Plan B HTTP + Next.js 15 como Portal Web y API Gateway.

- Repositorio GitHub: https://github.com/lucianayahuita/Hackathon_3_arqui
- Kata oficial: [docs/KATA ARQUITECTÓNICO - ExamenFinal.docx](docs/KATA%20ARQUITECT%C3%93NICO%20-%20ExamenFinal.docx)
- Informe 3ra Hackathon (plantilla adaptada): [docs/Informe_3RA_Hackathon_NeoLend.docx](docs/Informe_3RA_Hackathon_NeoLend.docx)
- Plan del día: [PLAN_HACKATHON.md](PLAN_HACKATHON.md) · Reglas y dueños: [AGENTS.md](AGENTS.md)
- Contratos: [contracts/](contracts/) · Diagramas C4/Scoring/Activo-Activo y ADRs: [docs/](docs/)

---

## 1. Arquitectura

```
                    Navegador (solo llama a /api/mN/*)
                                 │
                ┌────────────────▼─────────────────┐
                │ apps/web · Next.js 15   :3000    │  Panel de analítica (agrega GET /stats)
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
     │ Redpanda (Kafka API) :9092 · modulo1.* → M2, M4              │
     │                              modulo3.* → M5, M6              │
     │ Plan B: POST /eventos directo al servicio consumidor          │
     └──────────────────────────────────────────────────────────────┘
     Postgres 16 :5433 → db_modulo1 … db_modulo6 (una por servicio, nunca compartida)
```

**Principios:** Database per Service · comunicación solo por HTTP o eventos · reglas de negocio en el backend · baja lógica (`activo=false`) · auditoría append-only · consumo de eventos idempotente · Plan B HTTP si Kafka falla.

## 2. Servicios, puertos y dueños

| Componente | Carpeta | Puerto | Gateway | BD | MVP | Back | Front |
|---|---|---|---|---|---|---|---|
| Panel de Analítica + Gateway | `apps/web` | **3000** | — | — | todos | — | Luciana / Axl |
| M1 · Créditos (CQRS + Event Sourcing + Firma Ed25519) | `services/ms-modulo1` | **3001** | `/api/m1/*` | `db_modulo1` | 1 y 4 | Jean | Axl (auditoría: Luciana) |
| M2 · Motor de Scoring (SHAP · Blue/Green · CB) | `services/ms-modulo2` | **3002** | `/api/m2/*` | `db_modulo2` | 1 (60%) | Laura | Luciana |
| M3 · Servicio de Desembolsos | `services/ms-modulo3` | **3003** | `/api/m3/*` | `db_modulo3` | 2 (70%) | Elias | Luciana |
| M4 · Servicio de Cobranza | `services/ms-modulo4` | **3004** | `/api/m4/*` | `db_modulo4` | 2 (70%) | Jean | Axl |
| M5 · Portal de Inversionistas (Read Model) | `services/ms-modulo5` | **3005** | `/api/m5/*` | `db_modulo5` | 3 (80%) | Laura | Luciana |
| M6 · Identidad, Fraude Local y Educación | `services/ms-modulo6` | **3006** | `/api/m6/*` | `db_modulo6` | 3 (80%) | Elias | Axl |
| Plantilla (no tocar) | `services/ms-template` | 3000* | — | `db_template` | — | — | — |

\* La plantilla no se levanta en la hackathon.

### Infraestructura (Docker)

| Contenedor | Imagen | Puerto host | Credenciales / notas |
|---|---|---|---|
| `hack-postgres` | `postgres:16-alpine` | **5433** → 5432 | usuario `hack` · clave `hack` · crea `db_template`, `db_modulo1..6` (`docker/init.sql`) |
| `hack-redpanda` | `redpandadata/redpanda:v24.2.18` | **9092** | Kafka API; listener interno `redpanda:9093` para contenedores |
| `hack-console` | `redpandadata/console:v2.8.5` | **8080** | Solo con `--profile tools` (ver topics y mensajes) |

Perfiles de `docker-compose.yml`:
- *(sin perfil)*: solo Postgres + Redpanda (uso diario; servicios y front corren local con hot reload).
- `tools`: agrega la consola de Redpanda.
- `full`: además construye y levanta los 6 servicios y el front en contenedores (demo).

## 3. Endpoints comunes de cada servicio

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/docs` | Swagger |
| GET | `/health` | `{ status, servicio, modulo, db, eventos: { modo, kafka, consume, planB }, fecha }` |
| GET | `/stats` | Métricas para el Panel. **Shape exacto**, ver abajo |
| GET | `/registros` | Lista. Query opcional: `estado`, `q`, `incluirInactivos`, `limit` |
| GET | `/registros/:id` | Detalle (404 si no existe) |
| POST | `/registros` | Crea `{ codigo, nombre, monto? }` · 409 si el código existe · **publica** `moduloN.registro.creado` |
| PATCH | `/registros/:id` | Actualiza datos |
| PATCH | `/registros/:id/estado` | `{ estado }` · regla: `PENDIENTE → EN_PROCESO → COMPLETADO` (o `RECHAZADO`); otra transición = 400 · **publica** `moduloN.registro.estado-cambiado` |
| DELETE | `/registros/:id` | Baja lógica (`activo=false`) |
| GET | `/registros/auditoria` | Bitácora append-only |
| POST | `/eventos` | Plan B HTTP: recibe un evento (202 `{ duplicado }`) |
| GET | `/eventos` | Últimos eventos recibidos (evidencia) |

**`GET /stats` (contrato con el front, no renombrar claves):**

```json
{
  "servicio": "Servicio M3",
  "modulo": "modulo3",
  "total": 12,
  "activos": 11,
  "porEstado": [{ "nombre": "PENDIENTE", "cantidad": 3 }, { "nombre": "COMPLETADO", "cantidad": 4 }],
  "montoTotal": 6462.5,
  "eventosRecibidos": 0,
  "ultimaActualizacion": "2026-12-08T14:05:00.000Z"
}
```

## 4. Eventos

Sobre común (Kafka y Plan B HTTP envían **el mismo JSON**):

```json
{ "id": "uuid", "tipo": "modulo1.registro.creado", "origen": "modulo1", "fecha": "ISO-8601", "datos": { "id": 1, "codigo": "M1-0001" } }
```

| Publica | Topics | Consumen (Kafka) | Plan B HTTP (`EVENT_SUBSCRIBERS`) |
|---|---|---|---|
| M1 | `modulo1.registro.creado`, `modulo1.registro.estado-cambiado` | M2, M4 | `http://localhost:3002`, `http://localhost:3004` |
| M3 | `modulo3.registro.creado`, `modulo3.registro.estado-cambiado` | M5, M6 | `http://localhost:3005`, `http://localhost:3006` |

- `EVENTS_MODE=kafka`: publica en Redpanda; si Kafka no está disponible, cae solo a HTTP.
- `EVENTS_MODE=http`: Plan B directo (sin Kafka).
- El consumo es idempotente por `id` (tabla `EventoRecibido`); la reacción de negocio va en `EventosService.manejar()`.

## 5. Variables de entorno (`services/ms-moduloN/.env`)

`dev-all.ps1` copia `.env.example` → `.env` si no existe.

| Variable | Ejemplo (M1) | Para qué |
|---|---|---|
| `SERVICE_NAME` | `"Servicio Central (M1)"` | Título en Swagger, `/health`, `/stats` |
| `MODULE_KEY` | `modulo1` | Prefijo de topics y del seed |
| `PORT` | `3001` | Puerto HTTP |
| `DATABASE_URL` | `postgresql://hack:hack@localhost:5433/db_modulo1?schema=public` | BD propia |
| `EVENTS_MODE` | `kafka` | `kafka` o `http` |
| `KAFKA_BROKERS` | `localhost:9092` | Brokers |
| `KAFKA_TOPICS_CONSUME` | *(vacío en M1)* | Topics que consume, separados por coma |
| `EVENT_SUBSCRIBERS` | `http://localhost:3002,http://localhost:3004` | Destinos del Plan B |

Front: `MS1_URL..MS6_URL` (opcionales) cambian el destino del gateway; por defecto `http://localhost:300N`.

## 6. Modelo de datos y seeds

Cada servicio tiene en `prisma/schema.prisma`:

| Modelo | Campos | Uso |
|---|---|---|
| `Registro` | `id`, `codigo` (único), `nombre`, `estado`, `monto`, `activo`, `creadoEn`, `actualizadoEn` | Entidad de ejemplo: **reemplazar por la real del kata** |
| `Auditoria` | `id`, `accion`, `entidad`, `entidadId`, `detalle` (JSON), `fecha` | Append-only |
| `EventoRecibido` | `id` (del evento), `tipo`, `origen`, `datos`, `canal` (`kafka`/`http`), `fecha` | Idempotencia y evidencia |

**Seed** (`prisma/seed.ts`, se corre con `npm run db:setup`):
- Borra y crea **12 registros** por servicio con códigos `M1-0001 … M1-0012` (prefijo según el módulo).
- Estados repartidos en PENDIENTE, EN_PROCESO, COMPLETADO y RECHAZADO; montos de 150 a ~1.100 Bs; el último queda inactivo (baja lógica) → `total: 12`, `activos: 11`.
- Es repetible: volver a correrlo deja la BD como al inicio.

## 7. Front (`apps/web`)

| Ruta | Pantalla | Dueño |
|---|---|---|
| `/ingresar` | Ingreso por rol (pantalla dividida, simulado) | Luciana |
| `/` | Panel de analítica (KPIs, gráficos, salud de servicios) | Luciana |
| `/modulo1`, `/modulo4`, `/modulo6` | Pantallas de módulo | Axl |
| `/modulo2`, `/modulo3`, `/modulo5` | Pantallas de módulo | Luciana |

Roles simulados (`lib/rol.ts`): **Administrador** (todo) · **Operador** (M1–M3) · **Supervisor** (M4–M6) · **Analista** (solo panel).
Si un servicio no responde, la pantalla muestra datos simulados (`lib/mocks.ts`) con el badge "Datos simulados".

Stack: Next.js 15 · React 19 · TypeScript · Tailwind v4 · shadcn/ui (base-ui) · recharts · sonner · react-hook-form + zod.

## 8. Cómo arrancar

```powershell
.\scripts\docker-pull.ps1        # una vez, el día anterior (descarga imágenes)
.\scripts\dev-all.ps1            # BD + Redpanda → db:setup (seed) → 6 servicios → front
```

Opciones de `dev-all.ps1`: `-Solo 1,2` (solo esos servicios) · `-PlanB` (sin Kafka) · `-SinFront` · `-SinSetup` (no vuelve a sembrar).

Manual, servicio por servicio:

```powershell
docker compose up -d
cd services/ms-modulo1; npm ci; npm run db:setup; npm run start:dev
cd apps/web; npm ci; npm run dev
```

Orden: **BD/Redpanda → `db:setup` → servicios → front**.

## 9. Verificación

```powershell
npm run smoke                                          # directo a los puertos 3001..3006
$env:SMOKE_BASE="http://localhost:3000/api/m"; npm run smoke   # a través del gateway
cd apps/web; npm run build                             # el front compila
```

El smoke revisa `/health`, el shape de `/stats`, el flujo crítico (M1 crea → M2/M4 reciben el evento), la regla de negocio (400), query opcional sin 400, Plan B y la idempotencia.

## 10. Scripts

| Comando | Qué hace |
|---|---|
| `.\scripts\dev-all.ps1` | Levanta todo en orden |
| `.\scripts\docker-pull.ps1` | Descarga imágenes por adelantado |
| `npm run smoke` | Smoke tests de punta a punta |
| `npm run generar:servicios` | Regenera `ms-modulo1..6` desde la plantilla (solo Axl; `--force` para pisar) |
| `docker compose --profile tools up -d` | Consola de Kafka en :8080 |
| `docker compose --profile full up -d --build` | Demo containerizada completa |
| `docker compose down` | Apaga contenedores (`-v` borra también los datos) |
