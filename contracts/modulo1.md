# Contrato — Servicio de Créditos (`ms-modulo1`)

> Dueño del contrato: **Axl** · Dueño back: **Jean** · Dueño front: **Axl** (`app/modulo1`) · **Luciana** (`app/modulo1/auditoria`)
> Estado: `CONGELADO` (alineado a `main` · Sprint 1 y 2). Cambios solo acordados con Axl.

| Dato | Valor |
|---|---|
| MVP | **MVP 1** (60% — Incisos I y III) y **MVP 4** (100% — Inciso b: trazabilidad firmada) |
| Puerto | `3001` · Gateway `/api/m1/*` |
| Base de datos | `db_modulo1` (PostgreSQL 16 · CQRS + Event Sourcing append-only) |
| Swagger | http://localhost:3001/docs |

## 1. Entidades (Prisma)

### `EventoCredito` (Event Store — **append-only**, nunca UPDATE/DELETE)
| Campo | Tipo | Obligatorio | Regla |
|---|---|---|---|
| id | int | sí | autoincrement |
| streamId | string/int | sí | id de la solicitud |
| version | int | sí | `@@unique([streamId, version])` (concurrencia optimista) |
| tipo | string | sí | `SolicitudRecibida`, `ScoreCalculado`, `FraudeVerificado`, `AprobadaAutomatica`, `EscaladaRevision`, `AprobadaManual`, `Rechazada`, `Desembolsada`, `PagoRegistrado`, `BonificacionAplicada` |
| datos | json | sí | snapshot del evento (incluye entradas, SHAP y pesos del modelo en `ScoreCalculado`) |
| actor | json | sí | `{ usuario, rol }` |
| fecha | ISO 8601 | sí | timestamp inmutable |
| hashPrevio | string | sí | hash del evento anterior (`GENESIS` para el primero) |
| hash | string | sí | `SHA-256(hashPrevio + streamId + version + tipo + datos + fecha)` |
| firma | string | sí | firma **Ed25519** sobre `hash` (`crypto` nativo, MVP 4) |

### `SolicitudVista` (Proyección / Lado de lectura CQRS)
- `id`, `clienteDoc` (cifrado **AES-256-GCM**), `clienteNombre`, `canal` (`APP` \| `COMERCIO`), `comercioId?`, `monto`, `plazoMeses`, `estado` (`RECIBIDA` \| `EN_EVALUACION` \| `APROBADA_AUTOMATICA` \| `REVISION_MANUAL` \| `APROBADA_MANUAL` \| `RECHAZADA` \| `DESEMBOLSADA` \| `EN_COBRANZA`), `score?`, `banda?`, `riesgoFraude?`, `motivo?`, `tasa`, `creadoEn`, `decididoEn?`, `tiempoDecisionMs?`.
- Mantener `Auditoria` y `EventoRecibido` de la plantilla.

## 2. Endpoints (cabeceras `x-rol` y `x-usuario`)

| Método | Ruta | Roles permitidos | Descripción |
|---|---|---|---|
| POST | `/solicitudes` | `SOLICITANTE`, `COMERCIO`, `ADMIN` | Crea solicitud (comando) → evento `SolicitudRecibida` |
| GET | `/solicitudes` | `ANALISTA`, `ADMIN` | Lista (`?estado=&canal=&limit=`) |
| GET | `/solicitudes/mias` | `SOLICITANTE` | Solicitudes del `x-usuario` |
| GET | `/solicitudes/:id` | internos | Detalle (proyección) + evidencia (score, SHAP, fraude) |
| GET | `/solicitudes/revision` | `ANALISTA` | Bandeja de revisión manual |
| POST | `/solicitudes/:id/aprobar` | `ANALISTA` | Resuelve revisión manual (`motivo` obligatorio) |
| POST | `/solicitudes/:id/rechazar` | `ANALISTA` | Rechaza revisión manual (`motivo` obligatorio) |
| GET | `/solicitudes/:id/eventos` | `ANALISTA`, `SUPERINTENDENCIA` | Stream crudo de eventos |
| POST | `/proyecciones/reconstruir` | `ADMIN` | Reconstruye `SolicitudVista` reproduciendo `EventoCredito` |
| GET | `/auditoria/creditos/:id` | `SUPERINTENDENCIA`, `ADMIN` | **MVP 4**: traza completa (entradas, pesos/versión, decisión, actor, hash, firma) |
| GET | `/auditoria/verificar` | `SUPERINTENDENCIA`, `ADMIN` | Verifica cadena de hashes y firmas → `{ valido, eventos, primerError? }` |
| GET | `/auditoria/clave-publica` | `SUPERINTENDENCIA` | Clave pública Ed25519 para verificación externa |
| GET | `/health` · `/stats` · `POST /eventos` · `GET /eventos` | — | Plantilla base |

## 3. Reglas de negocio (SIEMPRE en el backend)

- **RN-1.1**: `monto ≤ 500` y `score ≥ 650` y `riesgoFraude ≠ ALTO` → `APROBADA_AUTOMATICA` (< 90 s, sin intervención humana).
- **RN-1.2**: `monto ≤ 500` y `score < 650` → `RECHAZADA` (*"Score insuficiente"*).
- **RN-1.3**: `monto > 500` → `REVISION_MANUAL` con evidencia precargada (score, SHAP, fraude).
- **RN-1.4**: `riesgoFraude === ALTO` → `RECHAZADA` siempre (`FRAUDE_REQUERIDO=false` durante MVP 1 hasta activar M6).
- **RN-1.5**: Solo `ANALISTA` resuelve revisiones (`@Roles` → `403`: *"Solo un analista de riesgo puede aprobar créditos en revisión"*).
- **RN-1.6**: Un solicitante no puede tener otra solicitud en evaluación (`409`).
- **RN-1.7**: `EventoCredito` es estrictamente append-only (nunca UPDATE/DELETE).
- **RN-1.8 (MVP 4)**: Encadenamiento `SHA-256` + firma `Ed25519` con `crypto` nativo; tasa base por banda (`A 18%`, `B 24%`, `C 32%`) menos bonificación educativa.

## 4. Eventos

| Publica (topic) | Cuándo | Consumidores |
|---|---|---|
| `creditos.solicitud.recibida` | `POST /solicitudes` | M2 Scoring, M6 Fraude |
| `creditos.credito.aprobado` | Aprobación auto/manual | M3 Desembolsos, M5 Inversionistas |
| `creditos.credito.rechazado` | Rechazo | M5 Inversionistas |
| `creditos.revision.requerida` | Escalamiento `> USD 500` o buró degradado | M5 Inversionistas |

- **Consume:** `scoring.score.calculado`, `fraude.verificacion.completada`, `desembolsos.desembolso.completado`, `desembolsos.desembolso.fallido`, `cobranza.pago.registrado`, `educacion.bonificacion.otorgada`.
- **Plan B (`EVENT_SUBSCRIBERS`):** `http://localhost:3002,http://localhost:3003,http://localhost:3005,http://localhost:3006`.

## 5. `GET /stats` — SHAPE EXACTO

```json
{
  "servicio": "Servicio de Créditos",
  "modulo": "modulo1",
  "total": 15,
  "activos": 14,
  "porEstado": [
    { "nombre": "APROBADA_AUTOMATICA", "cantidad": 6 },
    { "nombre": "REVISION_MANUAL", "cantidad": 4 },
    { "nombre": "DESEMBOLSADA", "cantidad": 3 },
    { "nombre": "RECHAZADA", "cantidad": 2 }
  ],
  "montoTotal": 12450.0,
  "eventosRecibidos": 18,
  "ultimaActualizacion": "2026-12-08T18:50:00.000Z",
  "aprobacionAutomaticaPct": 60.0,
  "tiempoMedioDecisionMs": 1450,
  "enRevision": 4,
  "montoAprobado": 9800.0
}
```
