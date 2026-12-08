# AGENTS.md — ms-modulo1 · Servicio de Créditos (CQRS + Event Sourcing)

> Lee también el `AGENTS.md` de la raíz. **Contrato:** `contracts/modulo1.md` (manda sobre este archivo).

| Dato | Valor |
|---|---|
| Nombre real | **Servicio de Créditos** |
| Dueño back | **Jean** (único que edita esta carpeta) |
| Dueño front | Axl (`app/modulo1`) · Luciana (`app/modulo1/auditoria`) |
| MVP / Sprint | **MVP 1** (Sprint 1) + **MVP 4** (Sprint 2) |
| Puerto | **3001** · Swagger http://localhost:3001/docs |
| BD | Postgres `db_modulo1` (event store append-only + proyecciones) |
| Hitos | PR MVP 1 **19:30** · PR MVP 4 **20:50** |

## Qué hace
Recibe la solicitud de crédito (solo documento de identidad + monto + plazo), orquesta la decisión con los eventos de Scoring y Fraude, aplica la **aprobación automática** y gestiona la **revisión manual**. Es la **fuente de verdad** del ciclo de vida del crédito mediante **Event Sourcing**, y desde el MVP 4 cada evento queda **encadenado por hash y firmado digitalmente** para la Superintendencia.

## Modelo propuesto (Prisma)
- `EventoCredito` (event store, **append-only**): `id`, `streamId` (id de la solicitud), `version`, `tipo`, `datos` (JSON), `actor` (JSON `{usuario, rol}`), `fecha`, `hashPrevio`, `hash`, `firma`. `@@unique([streamId, version])` → concurrencia optimista.
- `SolicitudVista` (proyección / lado de lectura): `id`, `clienteDoc` (cifrado AES-256-GCM), `clienteNombre`, `canal` (`APP` | `COMERCIO`), `comercioId?`, `monto`, `plazoMeses`, `estado`, `score?`, `banda?`, `riesgoFraude?`, `motivo?`, `tasa`, `creadoEn`, `decididoEn?`, `tiempoDecisionMs?`.
- Estados: `RECIBIDA → EN_EVALUACION → APROBADA_AUTOMATICA | REVISION_MANUAL → APROBADA_MANUAL | RECHAZADA → DESEMBOLSADA → (EN_COBRANZA)`.
- Mantener `Auditoria` y `EventoRecibido` de la plantilla.

## Endpoints propuestos
| Método | Ruta | Rol | Descripción |
|---|---|---|---|
| POST | `/solicitudes` | SOLICITANTE, COMERCIO, ADMIN | Crea la solicitud (comando) → evento `SolicitudRecibida` |
| GET | `/solicitudes` | ANALISTA, ADMIN | Lista (query: `estado`, `canal`, `limit`) |
| GET | `/solicitudes/mias` | SOLICITANTE | Las del `x-usuario` |
| GET | `/solicitudes/:id` | todos los internos | Detalle (proyección) + evidencia (score, SHAP, fraude) |
| GET | `/solicitudes/revision` | ANALISTA | Bandeja de revisión manual |
| POST | `/solicitudes/:id/aprobar` · `/rechazar` | **ANALISTA** | Resuelve la revisión manual (motivo obligatorio) |
| GET | `/solicitudes/:id/eventos` | ANALISTA, SUPERINTENDENCIA | Stream de eventos crudo |
| POST | `/proyecciones/reconstruir` | ADMIN | Reconstruye `SolicitudVista` reproduciendo eventos (demuestra ES) |
| GET | `/auditoria/creditos/:id` | **SUPERINTENDENCIA**, ADMIN | **MVP 4**: traza completa (entradas, pesos/versión del modelo, decisión, actor, hash, firma) |
| GET | `/auditoria/verificar` | SUPERINTENDENCIA, ADMIN | Recorre la cadena y verifica hashes + firmas → `{ valido, eventos, primerError? }` |
| GET | `/auditoria/clave-publica` | SUPERINTENDENCIA | Clave pública Ed25519 para verificar fuera del sistema |
| GET | `/health` · `/stats` · `POST /eventos` · `GET /eventos` | — | De la plantilla |

## Reglas de negocio (en el service)
- **RN-1.1** Aprobación automática: `monto ≤ 500` y `score ≥ 650` y fraude ≠ `ALTO` → `APROBADA_AUTOMATICA` (sin humano).
- **RN-1.2** `monto ≤ 500` y `score < 650` → `RECHAZADA` (motivo: "Score insuficiente").
- **RN-1.3** `monto > 500` → `REVISION_MANUAL` con evidencia precargada (score, SHAP, fraude).
- **RN-1.4** Fraude `ALTO` → `RECHAZADA` siempre. Mientras M6 no exista (MVP 1), `FRAUDE_REQUERIDO=false` y se decide solo con el score.
- **RN-1.5** Solo `ANALISTA` resuelve revisiones (guard `@Roles`) → 403 "Solo un analista de riesgo puede aprobar créditos en revisión".
- **RN-1.6** Un solicitante no puede tener otra solicitud en evaluación (409).
- **RN-1.7** Los eventos **nunca** se actualizan ni se borran; toda corrección es un evento nuevo.
- **RN-1.8 (MVP 4)** `hash = SHA-256(hashPrevio + streamId + version + tipo + datos + fecha)`, `firma = Ed25519(hash)` con `crypto` nativo. Clave privada en `.env` (generada al primer arranque si no existe).
- Tasa base por banda (A 18 %, B 24 %, C 32 %) menos bonificación de educación.

## Eventos
- **Publica:** `creditos.solicitud.recibida` (→ M2, M6), `creditos.credito.aprobado` (→ M3, M5; `datos: {id, clienteNombre, monto, plazoMeses, tasa, banda, canalPreferido}`), `creditos.credito.rechazado`, `creditos.revision.requerida`.
- **Consume:** `scoring.score.calculado`, `fraude.verificacion.completada`, `desembolsos.desembolso.completado`, `desembolsos.desembolso.fallido`, `cobranza.pago.registrado`, `educacion.bonificacion.otorgada`. Cada uno se guarda como evento del stream de la solicitud.
- **Plan B (`EVENT_SUBSCRIBERS`):** `http://localhost:3002,http://localhost:3003,http://localhost:3005,http://localhost:3006`.

## `/stats` (shape base + extras)
Base del contrato + `aprobacionAutomaticaPct`, `tiempoMedioDecisionMs`, `enRevision`, `montoAprobado`. `porEstado` con `{nombre, cantidad}`.

## Comandos
```powershell
npm ci; npm run db:setup; npm run start:dev
```

## Reglas para la IA
1. Solo edita `services/ms-modulo1/`. 2. Sin dependencias nuevas (`crypto` nativo para AES/SHA/Ed25519). 3. Respeta el contrato. 4. Query opcionales con `@IsOptional() @Type(() => Number)`. 5. **Nada de UPDATE/DELETE sobre `EventoCredito`.** 6. No commit/push salvo pedido.

## Checklist
- [ ] Event store + proyección `SolicitudVista` + seed (10–15 solicitudes en distintos estados con su stream de eventos)
- [ ] `POST /solicitudes` publica `creditos.solicitud.recibida`
- [ ] Consumo de `scoring.score.calculado` + RN-1.1 a RN-1.4 (medir `tiempoDecisionMs`)
- [ ] Revisión manual con guard de rol (RN-1.5)
- [ ] `/stats` con shape exacto · PR **19:30 (MVP 1)**
- [ ] Consumo de desembolso/pago/bonificación
- [ ] **MVP 4:** hash encadenado + firma + `/auditoria/*` · PR **20:50**
- [ ] Endpoints, reglas y capturas → **Elias** (fase de ejecución)
