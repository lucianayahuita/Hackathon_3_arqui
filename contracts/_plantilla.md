# Contrato — {Nombre real del servicio} (`ms-moduloX`)

> Dueño del contrato: **Axl** · Dueño back: **{Jean|Laura|Elias}** · Dueño front: **{Luciana|Axl}**
> Estado: `BORRADOR` → `CONGELADO (hh:mm)` · Cambios solo acordados con Axl (y se anotan abajo).

| Dato | Valor |
|---|---|
| MVP | X (ponderación %) |
| Puerto | 300X · Gateway `/api/mX/*` |
| Base de datos | `db_moduloX` (Postgres 16 / TimescaleDB / …) |
| Swagger | http://localhost:300X/docs |

## 1. Entidades

| Campo | Tipo | Obligatorio | Regla |
|---|---|---|---|
| id | int (autoincrement) | sí | — |
| codigo | string | sí | único |
| estado | enum | sí | PENDIENTE \| EN_PROCESO \| COMPLETADO \| RECHAZADO |
| activo | boolean | sí | baja lógica (`false`), nunca DELETE físico |
| creadoEn | ISO 8601 | sí | — |

## 2. Endpoints

| Método | Ruta | Body / Query | Respuesta | Errores |
|---|---|---|---|---|
| GET | `/registros` | `?estado=&q=&limit=` (todos opcionales) | `Registro[]` | 400 query inválida |
| GET | `/registros/:id` | — | `Registro` | 404 |
| POST | `/registros` | `CrearRegistro` | 201 `Registro` | 400 validación · 409 código duplicado |
| PATCH | `/registros/:id/estado` | `{ "estado": "EN_PROCESO" }` | `Registro` | 400 transición no permitida |
| DELETE | `/registros/:id` | — | `Registro` (activo=false) | 404 |
| GET | `/health` | — | `Health` | — |
| GET | `/stats` | — | `Stats` (**shape exacto, §5**) | — |
| POST | `/eventos` | `Evento` (Plan B) | 202 `{ duplicado }` | 400 |
| GET | `/eventos` | — | `EventoRecibido[]` | — |

## 3. Reglas de negocio (SIEMPRE en el backend)

- **RN-X1**: … (mensaje de error exacto que verá el usuario en el toast: "…")
- **RN-X2**: …

## 4. Eventos

Sobre común (Kafka y Plan B HTTP usan el MISMO JSON):

```json
{ "id": "uuid", "tipo": "moduloX.entidad.accion", "origen": "moduloX", "fecha": "2026-12-08T14:05:00.000Z", "datos": { } }
```

| Publica (topic) | Cuándo | `datos` |
|---|---|---|
| `moduloX.registro.creado` | POST ok | `{ id, codigo, estado, monto }` |

| Consume (topic) | Reacción |
|---|---|
| `moduloY.registro.creado` | … |

## 5. `GET /stats` — SHAPE EXACTO (lección 1: no renombrar claves)

```json
{
  "servicio": "Nombre real",
  "modulo": "moduloX",
  "total": 12,
  "activos": 11,
  "porEstado": [ { "nombre": "PENDIENTE", "cantidad": 3 }, { "nombre": "COMPLETADO", "cantidad": 5 } ],
  "montoTotal": 5230.5,
  "eventosRecibidos": 4,
  "ultimaActualizacion": "2026-12-08T14:05:00.000Z"
}
```

- Los pares SIEMPRE son `{ "nombre", "cantidad" }` (nunca `modo`, `tipo`, `label`).
- Campos extra se agregan al final y se reflejan en `apps/web/lib/types.ts` (`StatsMX`).

## 6. Ejemplos JSON

```json
// POST /registros
{ "codigo": "MX-0100", "nombre": "Solicitud de ejemplo", "monto": 250.5 }
```

```json
// 400 de regla (formato NestJS, el front muestra "message" en un toast)
{ "statusCode": 400, "message": "Transición no permitida: PENDIENTE → COMPLETADO", "error": "Bad Request" }
```

## 7. Registro de cambios

| Hora | Cambio | Acordado por |
|---|---|---|
| | | |
