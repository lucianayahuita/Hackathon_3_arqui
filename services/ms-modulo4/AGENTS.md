# AGENTS.md — ms-modulo4 · Servicio de Cobranza

> Lee también el `AGENTS.md` de la raíz. **Contrato:** `contracts/modulo4.md` (manda sobre este archivo).

| Dato | Valor |
|---|---|
| Nombre real | **Servicio de Cobranza** |
| Dueño back | **Jean** (único que edita esta carpeta) |
| Dueño front | Axl (`app/modulo4`) |
| MVP / Sprint | **MVP 2** · Sprint 2 |
| Puerto | **3004** · Swagger http://localhost:3004/docs |
| BD | Postgres `db_modulo4` |
| Hito | PR **20:05 (MVP 2)** |

## Qué hace
Gestiona el **ciclo de vida completo de la cobranza**: genera el plan de cuotas al desembolsar, registra pagos, calcula la mora, envía **recordatorios automáticos por WhatsApp/SMS/email** (simulados, con bitácora), gestiona **acuerdos de pago** y **reestructuraciones**, y genera el **reporte a burós de crédito**.

## Modelo propuesto (Prisma)
- `PlanPago`: `id`, `creditoId` (único), `cliente`, `monto`, `tasa`, `plazoMeses`, `estado` (`VIGENTE` | `EN_MORA` | `REESTRUCTURADO` | `CANCELADO`), `segmento` (banda de score).
- `Cuota`: `id`, `planId`, `numero`, `vence`, `capital`, `interes`, `total`, `pagado`, `estado` (`PENDIENTE` | `PAGADA` | `VENCIDA`), `diasMora`.
- `Pago`: `id`, `cuotaId`, `monto`, `canal`, `fecha`.
- `Gestion` (recordatorio/contacto): `id`, `planId`, `canal` (`WHATSAPP` | `SMS` | `EMAIL`), `mensaje`, `resultado`, `fecha`.
- `Acuerdo`: `id`, `planId`, `tipo` (`ACUERDO_PAGO` | `REESTRUCTURACION`), `detalle` (JSON), `estado`, `creadoPor`, `fecha`.
- `ReporteBuro`: `id`, `periodo`, `registros` (JSON), `fecha`.

## Endpoints propuestos
| Método | Ruta | Rol | Descripción |
|---|---|---|---|
| GET | `/planes` | COBRANZA, ADMIN | Cartera (query: `estado`, `segmento`, `diasMoraMin`) |
| GET | `/planes/:id` | COBRANZA, ADMIN | Plan + cuotas + gestiones + acuerdos |
| GET | `/planes/mios` | SOLICITANTE | Planes del `x-usuario` |
| POST | `/pagos` | SOLICITANTE, COBRANZA | Registra pago de una cuota |
| POST | `/mora/procesar` | COBRANZA, ADMIN | Recalcula mora (simula el paso de días) y envía recordatorios |
| POST | `/planes/:id/recordatorio` | COBRANZA | Recordatorio manual por canal |
| POST | `/planes/:id/acuerdos` | **COBRANZA** | Acuerdo de pago |
| POST | `/planes/:id/reestructurar` | **COBRANZA** | Reestructuración (nuevo plazo/cuotas) |
| POST | `/reportes/buro` | COBRANZA, ADMIN | Genera reporte del periodo para burós |
| GET | `/health` · `/stats` · `POST /eventos` · `GET /eventos` | — | De la plantilla |

## Reglas de negocio
- **RN-4.1** Al consumir `desembolso.completado` se crea el plan con **sistema francés** (cuota fija).
- **RN-4.2** Recordatorios: 3 días antes del vencimiento (WhatsApp), el día del vencimiento (SMS), a los 5 días de mora (email + llamada de gestor).
- **RN-4.3** Mora > 0 días → cuota `VENCIDA` y plan `EN_MORA`; publica `cobranza.cuota.vencida`.
- **RN-4.4** Reestructuración solo con plan `EN_MORA` y solo por `COBRANZA` → 400/403 con mensaje claro; máximo **1** reestructuración por crédito.
- **RN-4.5** Un pago no puede exceder el saldo de la cuota; el exceso se aplica a la siguiente.
- **RN-4.6** Todas las cuotas pagadas → plan `CANCELADO`.

## Eventos
- **Consume:** `desembolsos.desembolso.completado`.
- **Publica:** `cobranza.pago.registrado`, `cobranza.cuota.vencida`, `cobranza.credito.reestructurado` → M1, M5.
- **Plan B (`EVENT_SUBSCRIBERS`):** `http://localhost:3001,http://localhost:3005`.

## `/stats` (shape base + extras)
Base (`porEstado` con `{nombre, cantidad}`) + `moraPct`, `montoVencido`, `recuperadoMes`, `gestionesPorCanal` (`[{nombre, cantidad}]`).

## Comandos
```powershell
npm ci; npm run db:setup; npm run start:dev
```

## Reglas para la IA
1. Solo edita `services/ms-modulo4/`. 2. Sin dependencias nuevas (mensajería simulada: se registra en `Gestion`, no se envía nada real). 3. Respeta el contrato. 4. No commit/push salvo pedido.

## Checklist
- [ ] Seed: 12 planes realistas (vigentes, en mora 5–60 días, uno reestructurado, uno cancelado) con cuotas y gestiones
- [ ] Plan francés al consumir `desembolso.completado`
- [ ] Pagos, mora, recordatorios por canal
- [ ] Acuerdos, reestructuración (guard `COBRANZA`), reporte a buró
- [ ] `/stats` con shape exacto · PR **20:05**
- [ ] Endpoints, reglas y capturas → **Elias** (fase de ejecución)
