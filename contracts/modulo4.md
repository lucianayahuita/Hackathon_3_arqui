# Contrato — Servicio de Cobranza (`ms-modulo4`)

> Dueño del contrato: **Axl** · Dueño back: **Jean** · Dueño front: **Axl** (`app/modulo4`)
> Estado: `CONGELADO` (alineado a `main` · MVP 2). Cambios solo acordados con Axl.

| Dato | Valor |
|---|---|
| MVP | **MVP 2** (70% — Inciso V: Ciclo completo de cobranza) |
| Puerto | `3004` · Gateway `/api/m4/*` |
| Base de datos | `db_modulo4` (PostgreSQL 16) |
| Swagger | http://localhost:3004/docs |

## 1. Entidades (Prisma)

- `PlanPago`: `id`, `creditoId` (único), `cliente`, `monto`, `tasa`, `plazoMeses`, `estado` (`VIGENTE` \| `EN_MORA` \| `REESTRUCTURADO` \| `CANCELADO`), `segmento` (banda de score).
- `Cuota`: `id`, `planId`, `numero`, `vence`, `capital`, `interes`, `total`, `pagado`, `estado` (`PENDIENTE` \| `PAGADA` \| `VENCIDA`), `diasMora`.
- `Pago`: `id`, `cuotaId`, `monto`, `canal`, `fecha`.
- `Gestion` (recordatorio/contacto): `id`, `planId`, `canal` (`WHATSAPP` \| `SMS` \| `EMAIL`), `mensaje`, `resultado`, `fecha`.
- `Acuerdo`: `id`, `planId`, `tipo` (`ACUERDO_PAGO` \| `REESTRUCTURACION`), `detalle` (JSON), `estado`, `creadoPor`, `fecha`.
- `ReporteBuro`: `id`, `periodo`, `registros` (JSON), `fecha`.

## 2. Endpoints (cabeceras `x-rol` y `x-usuario`)

| Método | Ruta | Roles permitidos | Descripción |
|---|---|---|---|
| GET | `/planes` | `COBRANZA`, `ADMIN` | Cartera (`?estado=&segmento=&diasMoraMin=`) |
| GET | `/planes/:id` | `COBRANZA`, `ADMIN` | Plan + cuotas + gestiones + acuerdos |
| GET | `/planes/mios` | `SOLICITANTE` | Planes del `x-usuario` |
| POST | `/pagos` | `SOLICITANTE`, `COBRANZA` | Registra pago de una cuota |
| POST | `/mora/procesar` | `COBRANZA`, `ADMIN` | Recalcula mora (simula paso de días) y dispara recordatorios |
| POST | `/planes/:id/recordatorio` | `COBRANZA` | Recordatorio manual por canal |
| POST | `/planes/:id/acuerdos` | `COBRANZA` | Crea acuerdo de pago |
| POST | `/planes/:id/reestructurar` | `COBRANZA` | Reestructura plan (nuevo plazo/cuotas) |
| POST | `/reportes/buro` | `COBRANZA`, `ADMIN` | Genera reporte del periodo para burós |
| GET | `/health` · `/stats` · `POST /eventos` · `GET /eventos` | — | Plantilla base |

## 3. Reglas de negocio (SIEMPRE en el backend)

- **RN-4.1**: Al consumir `desembolsos.desembolso.completado` crea el `PlanPago` con **sistema francés** (cuota fija).
- **RN-4.2**: Recordatorios automáticos: 3 días antes (WhatsApp), día de vencimiento (SMS), a los 5 días de mora (email + gestión).
- **RN-4.3**: `diasMora > 0` → cuota `VENCIDA` y plan `EN_MORA`; publica `cobranza.cuota.vencida`.
- **RN-4.4**: Reestructuración solo si `estado === EN_MORA` y rol `COBRANZA` (`400`/`403`); máximo **1** reestructuración por crédito.
- **RN-4.5**: Un pago que excede el saldo de la cuota aplica el excedente a la cuota siguiente.
- **RN-4.6**: Todas las cuotas `PAGADA` → plan `CANCELADO`.

## 4. Eventos

- **Consume:** `desembolsos.desembolso.completado`.
- **Publica:** `cobranza.pago.registrado`, `cobranza.cuota.vencida`, `cobranza.credito.reestructurado` → M1, M5.
- **Plan B (`EVENT_SUBSCRIBERS`):** `http://localhost:3001,http://localhost:3005`.

## 5. `GET /stats` — SHAPE EXACTO

```json
{
  "servicio": "Servicio de Cobranza",
  "modulo": "modulo4",
  "total": 12,
  "activos": 11,
  "porEstado": [
    { "nombre": "VIGENTE", "cantidad": 6 },
    { "nombre": "EN_MORA", "cantidad": 4 },
    { "nombre": "REESTRUCTURADO", "cantidad": 1 },
    { "nombre": "CANCELADO", "cantidad": 1 }
  ],
  "montoTotal": 9400.0,
  "eventosRecibidos": 10,
  "ultimaActualizacion": "2026-12-08T18:50:00.000Z",
  "moraPct": 14.2,
  "montoVencido": 1335.0,
  "recuperadoMes": 2840.0,
  "gestionesPorCanal": [
    { "nombre": "WHATSAPP", "cantidad": 18 },
    { "nombre": "SMS", "cantidad": 11 },
    { "nombre": "EMAIL", "cantidad": 7 }
  ]
}
```
