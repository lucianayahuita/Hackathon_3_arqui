# Contrato — Portal de Inversionistas (`ms-modulo5`)

> Dueño del contrato: **Axl** · Dueño back: **Laura** · Dueño front: **Luciana** (`app/modulo5`)
> Estado: `CONGELADO` (alineado a `main` · MVP 3). Cambios solo acordados con Axl.

| Dato | Valor |
|---|---|
| MVP | **MVP 3** (80% — Inciso VI: Portal de inversionistas en tiempo real) |
| Puerto | `3005` · Gateway `/api/m5/*` |
| Base de datos | `db_modulo5` (PostgreSQL 16 · Read Model CQRS) |
| Swagger | http://localhost:3005/docs |

## 1. Entidades (Prisma)

- `Fondo`: `id`, `nombre`, `capitalComprometido`, `capitalColocado`, `limiteExposicionPct` (JSON por banda), `activo`.
- `PosicionCredito`: `creditoId` (único), `fondoId`, `monto`, `tasa`, `plazoMeses`, `banda`, `estado` (`APROBADO` \| `DESEMBOLSADO` \| `EN_MORA` \| `CANCELADO`), `saldo`, `pagado`, `diasMora`, `fechaDesembolso?`.
- `MetricaSnapshot`: `id`, `fondoId`, `tir`, `moraPct`, `flujoProyectado` (JSON por mes), `exposicion` (JSON por banda), `fecha`.

## 2. Endpoints (cabeceras `x-rol` y `x-usuario`)

| Método | Ruta | Roles permitidos | Descripción |
|---|---|---|---|
| GET | `/fondos` | `ADMIN`, `SUPERINTENDENCIA` | Todos los fondos |
| GET | `/fondos/mio` | `INVERSIONISTA` | Fondo del `x-usuario` |
| GET | `/fondos/:id/metricas` | `INVERSIONISTA` (solo suyo), `SUPERINTENDENCIA`, `ADMIN` | TIR, morosidad por segmento, exposición |
| GET | `/fondos/:id/flujo` | ídem | Flujo de caja proyectado a 12 meses |
| GET | `/fondos/:id/creditos` | ídem | Posiciones (`?banda=&estado=`) |
| GET | `/fondos/:id/historico` | ídem | Snapshots históricos para gráficos |
| GET | `/health` · `/stats` · `POST /eventos` · `GET /eventos` | — | Plantilla base |

## 3. Reglas de negocio (SIEMPRE en el backend)

- **RN-5.1**: Asigna cada crédito aprobado al fondo con mayor capital disponible que no supere su límite de exposición en esa banda.
- **RN-5.2**: **TIR** calculada como la tasa que iguala a 0 el VAN de flujos (Newton-Raphson / bisección, sin dependencias externas).
- **RN-5.3**: Morosidad por segmento = `saldo en mora / saldo total` por banda `A/B/C/D`.
- **RN-5.4**: Flujo proyectado = cuotas pendientes por mes × `(1 − probabilidad de default de la banda)`.
- **RN-5.5**: Un `INVERSIONISTA` solo ve su propio fondo (`403`: *"Solo puedes consultar tu propio fondo"*).
- **RN-5.6**: Cada evento consumido recalcula y guarda un `MetricaSnapshot` (tiempo real; el front hace polling cada 5 s).

## 4. Eventos

- **Consume:** `creditos.credito.aprobado`, `desembolsos.desembolso.completado`, `cobranza.pago.registrado`, `cobranza.cuota.vencida`, `cobranza.credito.reestructurado`.
- **Publica:** ninguno (servicio de solo lectura CQRS).
- **Plan B:** recibe por `POST /eventos` desde M1, M3 y M4.

## 5. `GET /stats` — SHAPE EXACTO

```json
{
  "servicio": "Portal de Inversionistas",
  "modulo": "modulo5",
  "total": 30,
  "activos": 28,
  "porEstado": [
    { "nombre": "DESEMBOLSADO", "cantidad": 20 },
    { "nombre": "EN_MORA", "cantidad": 5 },
    { "nombre": "CANCELADO", "cantidad": 3 },
    { "nombre": "APROBADO", "cantidad": 2 }
  ],
  "montoTotal": 42500.0,
  "eventosRecibidos": 25,
  "ultimaActualizacion": "2026-12-08T18:50:00.000Z",
  "tirPromedio": 19.4,
  "moraPct": 9.8,
  "capitalColocado": 42500.0,
  "exposicionPorBanda": [
    { "nombre": "A", "cantidad": 12 },
    { "nombre": "B", "cantidad": 10 },
    { "nombre": "C", "cantidad": 6 },
    { "nombre": "D", "cantidad": 2 }
  ],
  "fondos": 5
}
```
