# AGENTS.md — ms-modulo3 · Servicio de Desembolsos

> Lee también el `AGENTS.md` de la raíz. **Contrato:** `contracts/modulo3.md` (manda sobre este archivo).

| Dato | Valor |
|---|---|
| Nombre real | **Servicio de Desembolsos** (multicanal) |
| Dueño back | **Elias** (único que edita esta carpeta) |
| Dueño front | Luciana (`app/modulo3`) |
| MVP / Sprint | **MVP 2** · se construye desde el Sprint 1 |
| Puerto | **3003** · Swagger http://localhost:3003/docs |
| BD | Postgres `db_modulo3` |
| Hito | PR **19:30** (base) · integrado en **MVP 2 (20:10)** |

## Qué hace
Al recibir un crédito aprobado, entrega el dinero por el canal elegido: **billetera digital**, **cuenta bancaria** o **red de corresponsales** (retiro en efectivo con código). Los proveedores se simulan con adaptadores (latencia y tasa de fallo configurables), con **reintentos, canal alterno e idempotencia**.

## Modelo propuesto (Prisma)
- `Desembolso`: `id`, `creditoId` (**único** → idempotencia), `beneficiario`, `monto`, `canal` (`BILLETERA` | `CUENTA` | `CORRESPONSAL`), `destino` (cifrado: número de billetera/cuenta), `estado` (`PENDIENTE` | `EN_PROCESO` | `COMPLETADO` | `FALLIDO`), `codigoRetiro?` (corresponsal), `referenciaProveedor?`, `creadoEn`, `completadoEn?`.
- `IntentoDesembolso`: `id`, `desembolsoId`, `canal`, `resultado` (`OK` | `ERROR`), `detalle`, `duracionMs`, `fecha`.
- `CanalConfig` (seed): `canal`, `habilitado`, `tasaFalloPct`, `latenciaMs`, `comision`.

## Endpoints propuestos
| Método | Ruta | Rol | Descripción |
|---|---|---|---|
| GET | `/desembolsos` | ANALISTA, ADMIN | Lista (query: `estado`, `canal`) |
| GET | `/desembolsos/:id` | ANALISTA, ADMIN | Detalle + intentos |
| POST | `/desembolsos` | ADMIN | Disparo manual (normalmente llega por evento) |
| POST | `/desembolsos/:id/reintentar` | ANALISTA, ADMIN | Reintenta un `FALLIDO` (opcionalmente con otro canal) |
| GET | `/canales` | todos los internos | Estado de cada canal |
| PATCH | `/canales/:canal` | ADMIN | Habilitar/deshabilitar o cambiar tasa de fallo (demo) |
| GET | `/health` · `/stats` · `POST /eventos` · `GET /eventos` | — | De la plantilla |

## Reglas de negocio
- **RN-3.1** Solo se desembolsan créditos que llegan por `creditos.credito.aprobado`; un crédito **no** se desembolsa dos veces (409 / evento ignorado).
- **RN-3.2** Hasta **3 intentos** con espera creciente; si el canal falla, se intenta un canal alterno habilitado (billetera → cuenta → corresponsal).
- **RN-3.3** Corresponsal: genera `codigoRetiro` de 8 dígitos con vigencia de 72 h.
- **RN-3.4** Canal deshabilitado → no se usa (400 si se pide explícitamente).
- **RN-3.5** El destino se guarda cifrado (AES-256-GCM).

## Eventos
- **Consume:** `creditos.credito.aprobado`.
- **Publica:** `desembolsos.desembolso.completado` (`datos: {creditoId, monto, canal, fecha, plazoMeses, tasa}`) → M1, M4, M5; `desembolsos.desembolso.fallido` → M1.
- **Plan B (`EVENT_SUBSCRIBERS`):** `http://localhost:3001,http://localhost:3004,http://localhost:3005`.

## `/stats` (shape base + extras)
Base (`porEstado` con `{nombre, cantidad}`) + `porCanal` (`[{nombre, cantidad}]`), `montoDesembolsado`, `tasaExitoPct`, `tiempoMedioMs`.

## Comandos
```powershell
npm ci; npm run db:setup; npm run start:dev
```

## Reglas para la IA
1. Solo edita `services/ms-modulo3/`. 2. Sin dependencias nuevas. 3. Respeta el contrato. 4. Idempotencia por `creditoId`. 5. No commit/push salvo pedido.

## Checklist
- [ ] Seed: 3 canales + 10 desembolsos históricos realistas
- [ ] Adaptadores simulados por canal + reintentos + canal alterno
- [ ] Consumo de `creditos.credito.aprobado` → publica `desembolso.completado` / `fallido`
- [ ] `/stats` con shape exacto · PR antes de **20:05**
- [ ] **Fase de ejecución del informe (Elias):** por microservicio M1–M6: endpoints, reglas de negocio, eventos, evidencias Swagger, pruebas (smoke) y capturas de cada MVP → se entrega a Luciana a las 21:00
