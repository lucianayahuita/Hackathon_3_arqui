# Contrato — Servicio de Desembolsos (`ms-modulo3`)

> Dueño del contrato: **Axl** · Dueño back: **Elias** · Dueño front: **Luciana** (`app/modulo3`)
> Estado: `CONGELADO` (alineado a `main` · MVP 2). Cambios solo acordados con Axl.

| Dato | Valor |
|---|---|
| MVP | **MVP 2** (70% — Inciso IV: Desembolso multicanal) |
| Puerto | `3003` · Gateway `/api/m3/*` |
| Base de datos | `db_modulo3` (PostgreSQL 16) |
| Swagger | http://localhost:3003/docs |

## 1. Entidades (Prisma)

- `Desembolso`: `id`, `creditoId` (**único** → idempotencia), `beneficiario`, `monto`, `canal` (`BILLETERA` \| `CUENTA` \| `CORRESPONSAL`), `destino` (cifrado **AES-256-GCM**), `estado` (`PENDIENTE` \| `EN_PROCESO` \| `COMPLETADO` \| `FALLIDO`), `codigoRetiro?` (8 dígitos, 72 h para corresponsal), `referenciaProveedor?`, `creadoEn`, `completadoEn?`.
- `IntentoDesembolso`: `id`, `desembolsoId`, `canal`, `resultado` (`OK` \| `ERROR`), `detalle`, `duracionMs`, `fecha`.
- `CanalConfig`: `canal`, `habilitado`, `tasaFalloPct`, `latenciaMs`, `comision`.

## 2. Endpoints (cabeceras `x-rol` y `x-usuario`)

| Método | Ruta | Roles permitidos | Descripción |
|---|---|---|---|
| GET | `/desembolsos` | `ANALISTA`, `ADMIN` | Lista (`?estado=&canal=`) |
| GET | `/desembolsos/:id` | `ANALISTA`, `ADMIN` | Detalle + historial de intentos |
| POST | `/desembolsos` | `ADMIN` | Disparo manual (normalmente llega por evento) |
| POST | `/desembolsos/:id/reintentar` | `ANALISTA`, `ADMIN` | Reintenta un `FALLIDO` (opcionalmente con otro canal) |
| GET | `/canales` | internos | Estado y configuración de los 3 canales |
| PATCH | `/canales/:canal` | `ADMIN` | Habilitar/deshabilitar o cambiar tasa de fallo (demo) |
| GET | `/health` · `/stats` · `POST /eventos` · `GET /eventos` | — | Plantilla base |

## 3. Reglas de negocio (SIEMPRE en el backend)

- **RN-3.1**: Solo se desembolsan créditos aprobados (`creditos.credito.aprobado`); un crédito **no** se desembolsa dos veces (`409` / idempotencia por `creditoId`).
- **RN-3.2**: Hasta **3 intentos** con espera creciente; si el canal falla, intenta un canal alterno habilitado (`BILLETERA → CUENTA → CORRESPONSAL`).
- **RN-3.3**: Corresponsal genera `codigoRetiro` de 8 dígitos con vigencia de 72 h.
- **RN-3.4**: Canal deshabilitado no se usa (`400` si se solicita explícitamente).
- **RN-3.5**: El campo `destino` se guarda cifrado con **AES-256-GCM**.

## 4. Eventos

- **Consume:** `creditos.credito.aprobado`.
- **Publica:** `desembolsos.desembolso.completado` (`datos: { creditoId, monto, canal, fecha, plazoMeses, tasa }`) → M1, M4, M5; `desembolsos.desembolso.fallido` → M1.
- **Plan B (`EVENT_SUBSCRIBERS`):** `http://localhost:3001,http://localhost:3004,http://localhost:3005`.

## 5. `GET /stats` — SHAPE EXACTO

```json
{
  "servicio": "Servicio de Desembolsos",
  "modulo": "modulo3",
  "total": 12,
  "activos": 12,
  "porEstado": [
    { "nombre": "COMPLETADO", "cantidad": 10 },
    { "nombre": "FALLIDO", "cantidad": 1 },
    { "nombre": "EN_PROCESO", "cantidad": 1 }
  ],
  "montoTotal": 8950.0,
  "eventosRecibidos": 12,
  "ultimaActualizacion": "2026-12-08T18:50:00.000Z",
  "porCanal": [
    { "nombre": "BILLETERA", "cantidad": 6 },
    { "nombre": "CUENTA", "cantidad": 4 },
    { "nombre": "CORRESPONSAL", "cantidad": 2 }
  ],
  "montoDesembolsado": 8450.0,
  "tasaExitoPct": 83.3,
  "tiempoMedioMs": 620
}
```
