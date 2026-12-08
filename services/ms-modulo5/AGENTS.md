# AGENTS.md — ms-modulo5 · Portal de Inversionistas

> Lee también el `AGENTS.md` de la raíz. **Contrato:** `contracts/modulo5.md` (manda sobre este archivo).

| Dato | Valor |
|---|---|
| Nombre real | **Portal de Inversionistas** (read model de la cartera) |
| Dueño back | **Laura** (única que edita esta carpeta) |
| Dueño front | Luciana (`app/modulo5`) |
| MVP / Sprint | **MVP 3** · Sprint 2 |
| Puerto | **3005** · Swagger http://localhost:3005/docs |
| BD | Postgres `db_modulo5` |
| Hito | PR **20:35 (MVP 3)** |

## Qué hace
Ofrece a los **~50 fondos inversionistas** métricas **en tiempo real** de la cartera que fondean: **TIR**, **morosidad por segmento**, **flujo de caja proyectado** y **exposición al riesgo**. Es el **lado de lectura (CQRS)**: construye sus datos **solo a partir de eventos** de Créditos, Desembolsos y Cobranza; nunca consulta otras BD.

## Modelo propuesto (Prisma)
- `Fondo`: `id`, `nombre`, `capitalComprometido`, `capitalColocado`, `limiteExposicionPct` (por banda), `activo`.
- `PosicionCredito`: `creditoId` (único), `fondoId`, `monto`, `tasa`, `plazoMeses`, `banda`, `estado` (`APROBADO` | `DESEMBOLSADO` | `EN_MORA` | `CANCELADO`), `saldo`, `pagado`, `diasMora`, `fechaDesembolso?`.
- `MetricaSnapshot`: `id`, `fondoId`, `tir`, `moraPct`, `flujoProyectado` (JSON por mes), `exposicion` (JSON por banda), `fecha`.

## Endpoints propuestos
| Método | Ruta | Rol | Descripción |
|---|---|---|---|
| GET | `/fondos` | ADMIN, SUPERINTENDENCIA | Todos los fondos |
| GET | `/fondos/mio` | **INVERSIONISTA** | Fondo del `x-usuario` |
| GET | `/fondos/:id/metricas` | INVERSIONISTA (solo el suyo), SUPERINTENDENCIA, ADMIN | TIR, morosidad por segmento, exposición |
| GET | `/fondos/:id/flujo` | ídem | Flujo de caja proyectado a 12 meses |
| GET | `/fondos/:id/creditos` | ídem | Posiciones (query: `banda`, `estado`) |
| GET | `/fondos/:id/historico` | ídem | Snapshots para gráfico de evolución |
| GET | `/health` · `/stats` · `POST /eventos` · `GET /eventos` | — | De la plantilla |

## Reglas de negocio
- **RN-5.1** Asignación de crédito aprobado a fondo: el de mayor capital disponible que no supere su **límite de exposición** para esa banda.
- **RN-5.2** **TIR**: tasa que iguala a 0 el VAN de los flujos (desembolsos negativos, cuotas cobradas + proyectadas positivas); cálculo con Newton-Raphson/bisección.
- **RN-5.3** Morosidad por segmento = saldo en mora / saldo total, por banda A/B/C/D.
- **RN-5.4** Flujo proyectado = cuotas pendientes por mes × (1 − probabilidad de default de la banda).
- **RN-5.5** Un `INVERSIONISTA` solo ve su fondo → 403 "Solo puedes consultar tu propio fondo".
- **RN-5.6** Cada evento consumido recalcula y guarda un `MetricaSnapshot` (tiempo real; el front refresca cada 5 s).

## Eventos
- **Consume:** `creditos.credito.aprobado`, `desembolsos.desembolso.completado`, `cobranza.pago.registrado`, `cobranza.cuota.vencida`, `cobranza.credito.reestructurado`.
- **Publica:** — (solo lectura).
- **Plan B:** recibe por `POST /eventos` desde M1, M3 y M4.

## `/stats` (shape base + extras)
Base (`porEstado` con `{nombre, cantidad}`) + `tirPromedio`, `moraPct`, `capitalColocado`, `exposicionPorBanda` (`[{nombre, cantidad}]`), `fondos`.

## Comandos
```powershell
npm ci; npm run db:setup; npm run start:dev
```

## Reglas para la IA
1. Solo edita `services/ms-modulo5/`. 2. Sin dependencias nuevas (TIR implementada a mano). 3. **Nunca** leer BD de otro servicio: todo llega por eventos. 4. Respeta el contrato. 5. No commit/push salvo pedido.

## Checklist
- [ ] Seed: 5 fondos (ej. "Fondo Andino I", "Pacífico Impacto") + 30 posiciones históricas con pagos y moras
- [ ] Consumo de eventos → posiciones + snapshot
- [ ] TIR, morosidad por segmento, flujo proyectado, exposición
- [ ] Guard: inversionista solo su fondo
- [ ] `/stats` con shape exacto · PR **20:35**
- [ ] Endpoints, fórmulas y capturas → **Elias** (fase de ejecución)
