# Contrato — Motor de Scoring (`ms-modulo2`)

> Dueño del contrato: **Axl** · Dueño back: **Laura** · Dueño front: **Luciana** (`app/modulo2`)
> Estado: `CONGELADO` (alineado a `main` · Sprint 1). Cambios solo acordados con Axl.

| Dato | Valor |
|---|---|
| MVP | **MVP 1** (60% — Inciso II + Contexto a: Circuit Breaker buró + Blue/Green ML) |
| Puerto | `3002` · Gateway `/api/m2/*` |
| Base de datos | `db_modulo2` (PostgreSQL 16) |
| Swagger | http://localhost:3002/docs |

## 1. Entidades (Prisma)

- `ModeloScoring`: `id`, `version` (ej. `v1.0`, `v1.1`), `ranura` (`AZUL` \| `VERDE`), `activo` (solo uno `true`), `pesos` (JSON por variable), `intercepto`, `umbral`, `creadoEn`, `activadoEn?`.
- `PerfilAlternativo`: `documento`, `pagoServiciosPct`, `antiguedadTelefoniaMeses`, `recargasMes`, `transaccionesBilletera`, `comprasEcommerce`, `devolucionesEcommerce`.
- `CacheBuro`: `documento`, `respuesta` (JSON), `fecha`, `expiraEn` (24 h).
- `DecisionScore`: `id`, `solicitudId`, `documento`, `score` (`300–850`), `banda` (`A` \| `B` \| `C` \| `D`), `shap` (`[{ variable, valor, aporte }]`), `entradas` (JSON), `modeloVersion`, `fuenteBuro` (`EN_VIVO` \| `CACHE` \| `SIN_BURO`), `duracionMs`, `fecha`.
- `BonoEducacion`: `documento`, `puntos`.

## 2. Endpoints (cabeceras `x-rol` y `x-usuario`)

| Método | Ruta | Roles permitidos | Descripción |
|---|---|---|---|
| POST | `/scores` | interno, `ADMIN` | Calcula el score de un documento (también se dispara por evento) |
| GET | `/scores` · `/scores/:solicitudId` | `ANALISTA`, `SUPERINTENDENCIA` | Decisiones con SHAP |
| GET | `/modelos` | `ANALISTA`, `SUPERINTENDENCIA`, `ADMIN` | Ranuras azul/verde y versión activa |
| POST | `/modelos` | `ADMIN` | Despliega nueva versión en la ranura inactiva |
| POST | `/modelos/activar` | `ADMIN` | Cambio atómico de ranura (sin downtime) |
| POST | `/modelos/rollback` | `ADMIN` | Vuelve a la ranura anterior |
| GET | `/buro/estado` | internos | `{ estado: CERRADO\|ABIERTO\|SEMIABIERTO, fallos, proximoIntento, cacheHits, llamadasPorSegundo }` |
| POST | `/buro/simulacion` | `ADMIN` | `{ caido: boolean, latenciaMs: number }` para demostrar el Circuit Breaker |
| POST | `/simulador/buro` | — | Buró SOAP/XML simulado (latencia 8–15 s, fallos aleatorios) |
| GET | `/sesgo` | `SUPERINTENDENCIA` | Reporte de sesgo demográfico mensual |
| GET | `/health` · `/stats` · `POST /eventos` · `GET /eventos` | — | Plantilla base |

## 3. Reglas de negocio (SIEMPRE en el backend)

- **RN-2.1**: Score logística normalizada en rango **300–850**; bandas `A ≥ 750`, `B ≥ 650`, `C ≥ 550`, `D < 550`.
- **RN-2.2**: Explicabilidad SHAP obligatoria (`aporte = peso × (valor − media)`), guardada y publicada en cada decisión.
- **RN-2.3**: Circuit Breaker propio (sin dependencias nuevas): timeout **3 s**, 3 fallos seguidos → `ABIERTO` 15 s → `SEMIABIERTO` (1 prueba) → `CERRADO`. Rate limit **10 req/s** (token bucket). Con circuito abierto usa `CacheBuro` (24 h) o `SIN_BURO` con penalización de −40 puntos (y marca `fuenteBuro` para que M1 pueda escalar a revisión manual si corresponde).
- **RN-2.4**: El pipeline nunca supera **60 s** (objetivo < 5 s gracias al Circuit Breaker).
- **RN-2.5**: Blue/Green: solo se activa una ranura válida; activar la ya activa → `400`. Cada decisión guarda `modeloVersion` y `entradas` (prepara auditoría MVP 4 desde MVP 1).
- **RN-2.6**: Bono de educación suma hasta `+30` puntos.
- **RN-2.7**: Sin variables demográficas protegidas (no discriminación).

## 4. Eventos

- **Consume:** `creditos.solicitud.recibida` → calcula score; `educacion.curso.completado` → acumula bono.
- **Publica:** `scoring.score.calculado` (`datos: { solicitudId, score, banda, shap, entradas, modeloVersion, fuenteBuro, duracionMs }`) → M1; `scoring.modelo.activado`.
- **Plan B (`EVENT_SUBSCRIBERS`):** `http://localhost:3001`.

## 5. `GET /stats` — SHAPE EXACTO

```json
{
  "servicio": "Motor de Scoring",
  "modulo": "modulo2",
  "total": 20,
  "activos": 20,
  "porEstado": [
    { "nombre": "A", "cantidad": 6 },
    { "nombre": "B", "cantidad": 8 },
    { "nombre": "C", "cantidad": 4 },
    { "nombre": "D", "cantidad": 2 }
  ],
  "montoTotal": 0,
  "eventosRecibidos": 15,
  "ultimaActualizacion": "2026-12-08T18:50:00.000Z",
  "scorePromedio": 702,
  "porBanda": [
    { "nombre": "A", "cantidad": 6 },
    { "nombre": "B", "cantidad": 8 },
    { "nombre": "C", "cantidad": 4 },
    { "nombre": "D", "cantidad": 2 }
  ],
  "modeloActivo": "v1.0",
  "estadoBuro": "CERRADO",
  "cacheHitPct": 42.5,
  "duracionMediaMs": 1280
}
```
