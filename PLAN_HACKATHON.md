# PLAN_HACKATHON.md — NeoLend Financial Corp. · Hackathon Final (08/12/2026)

> Kata: **Plataforma FinTech de Crédito Digital** (scoring con datos alternativos, crédito en minutos, cartera en tiempo real).
> Horario real: **18:30 – 21:20** (los últimos 10 min son para subir al LMS). Modalidad virtual (Teams); el docente llama lista al inicio.
> Scrum Master: **Luciana** · Arquitecto/Integrador: **Axl** · Back: **Jean, Laura, Elias**.

---

## 1. MVPs y ponderación

| MVP | % | Incisos del kata | Servicios | Sprint | Hito |
|---|---|---|---|---|---|
| **MVP 1** | 60 % | I. Solicitud de crédito (solo documento) · II. Motor de scoring con fuentes alternativas (SHAP) · III. Aprobación automática ≤ USD 500 en < 90 s, > 500 a revisión manual | **M1 Créditos** + **M2 Scoring** | Sprint 1 | **19:35** |
| **MVP 2** | 70 % | IV. Desembolso multicanal (billetera, cuenta, corresponsal) · V. Cobranza (recordatorios, acuerdos, reestructuración, reporte a buró) | **M3 Desembolsos** + **M4 Cobranza** | Sprint 2 | **20:10** |
| **MVP 3** | 80 % | VI. Portal de inversionistas en tiempo real · VII. Detección de fraude en la solicitud · VIII. Educación financiera gamificada | **M5 Inversionistas** + **M6 Identidad, Fraude y Educación** | Sprint 2 | **20:40** |
| **MVP 4** | 100 % | Contexto b) Trazabilidad auditada del scoring con **firma digital** para la Superintendencia | **M1 Créditos** (event store firmado) + M2 (versión/pesos del modelo) | Sprint 2 | **20:55** |

**Exigencias transversales del kata:** MVPs de complejidad media (no CRUD básicos) · microservicios obligatorios · **scoring como microservicio independiente con blue/green del modelo** · cada servicio con su BD · **CQRS + Event Sourcing en créditos** · circuit breaker + caché para el buró (contexto a) · enlaces a GitHub en el informe.

Regla de oro: los MVP se entregan **en orden**; no se integra el siguiente si el anterior no funciona en `main`.

## 2. Arquitectura

### 2.1 Microservicios

| Carpeta | Nombre real | MVP | Persistencia (BD propia) | Puerto | Back | Front |
|---|---|---|---|---|---|---|
| `ms-modulo1` | **Servicio de Créditos** (CQRS + Event Sourcing) | 1 y 4 | Postgres `db_modulo1` — *event store* append-only + proyecciones | 3001 | **Jean** | Axl (auditoría: Luciana) |
| `ms-modulo2` | **Motor de Scoring** | 1 | Postgres `db_modulo2` — modelos (azul/verde), fuentes, caché del buró, decisiones | 3002 | **Laura** | Luciana |
| `ms-modulo3` | **Servicio de Desembolsos** | 2 | Postgres `db_modulo3` — desembolsos, intentos por canal | 3003 | **Elias** | Luciana |
| `ms-modulo4` | **Servicio de Cobranza** | 2 | Postgres `db_modulo4` — planes, cuotas, pagos, gestiones, acuerdos | 3004 | **Jean** | Axl |
| `ms-modulo5` | **Portal de Inversionistas** (read model) | 3 | Postgres `db_modulo5` — fondos, posiciones, snapshots de métricas | 3005 | **Laura** | Luciana |
| `ms-modulo6` | **Identidad, Fraude y Educación** | 3 | Postgres `db_modulo6` — identidades robadas, verificaciones, cursos, progreso | 3006 | **Elias** | Axl |
| *(Panel de analítica)* | — (no es servicio) | todos | agrega `GET /stats` de los 6 | 3000 | — | **Luciana** |

> Las carpetas y BD conservan el nombre genérico (`ms-moduloN`, `db_moduloN`) para no romper scripts; el **nombre real** va en Swagger, `/health`, `modules.ts` y el informe.

### 2.2 Flujo de eventos (Kafka/Redpanda · Plan B HTTP con el mismo sobre)

| Publica | Topic | Lo consumen |
|---|---|---|
| M1 Créditos | `creditos.solicitud.recibida` | M2 Scoring, M6 Fraude |
| M1 Créditos | `creditos.credito.aprobado` | M3 Desembolsos, M5 Inversionistas |
| M1 Créditos | `creditos.credito.rechazado` · `creditos.revision.requerida` | M5 (métricas) |
| M2 Scoring | `scoring.score.calculado` | M1 Créditos |
| M2 Scoring | `scoring.modelo.activado` | (auditoría / informe) |
| M3 Desembolsos | `desembolsos.desembolso.completado` · `desembolsos.desembolso.fallido` | M1, M4 Cobranza, M5 |
| M4 Cobranza | `cobranza.pago.registrado` · `cobranza.cuota.vencida` · `cobranza.credito.reestructurado` | M1, M5 |
| M6 Identidad | `fraude.verificacion.completada` | M1 Créditos |
| M6 Identidad | `educacion.curso.completado` · `educacion.bonificacion.otorgada` | M2 (bono de score), M1 (bonificación de tasa) |

### 2.3 Flujo crítico (MVP 1 → MVP 2)

```
Solicitante/Comercio ─POST /api/m1/solicitudes {documento, monto, plazo}─▶ M1 Créditos
  M1: evento SolicitudRecibida (documento cifrado AES-256-GCM) ─▶ creditos.solicitud.recibida
  M2 Scoring: fuentes alternativas + buró SOAP (circuit breaker → caché → sin buró con penalización)
       ─▶ scoring.score.calculado {score, banda, shap[], modeloVersion, entradas}
  M6 Fraude (desde MVP 3): biometría local vs identidades robadas + reglas de velocidad
       ─▶ fraude.verificacion.completada {riesgo, coincidencias}
  M1 decide (REGLA EN BACKEND):
     fraude ALTO                         → RECHAZADO
     monto ≤ 500 y score ≥ umbral        → APROBADO_AUTOMATICO  ─▶ creditos.credito.aprobado
     monto ≤ 500 y score < umbral        → RECHAZADO
     monto > 500                         → REVISION_MANUAL (evidencia precargada) → Analista aprueba/rechaza
  M3 Desembolsos: canal billetera/cuenta/corresponsal ─▶ desembolsos.desembolso.completado
  M4 Cobranza: genera plan de cuotas (francés) → recordatorios, pagos, mora, acuerdos
  M5 Inversionistas: recalcula TIR, morosidad por segmento, flujo proyectado, exposición
  M1 (MVP 4): cada evento queda con hash encadenado + firma Ed25519 → GET /auditoria/creditos/:id
```

Objetivos medibles en la demo: decisión automática **< 90 s**, pipeline de scoring **< 60 s** (con buró lento el circuit breaker evita esperar 15 s).

### 2.4 Roles (ingreso simulado + autorización en backend)

| Rol (`x-rol`) | Usuario demo | Ve / hace |
|---|---|---|
| `SOLICITANTE` | María Quispe | Solicitar crédito, mis créditos y cuotas, pagar, cursos gamificados |
| `ANALISTA` | Analista de riesgo | Panel, bandeja de revisión manual (> USD 500), scoring con SHAP, alertas de fraude, desembolsos |
| `COBRANZA` | Gestor de cobranza | Panel, cartera en mora, recordatorios, acuerdos, reestructuración, reporte a buró |
| `INVERSIONISTA` | Fondo Andino I | Portal de inversionistas (solo su fondo) |
| `SUPERINTENDENCIA` | Superintendencia de Bancos | Panel, auditoría regulatoria (traza + verificación de firma), versiones del modelo (lectura) |
| `COMERCIO` | Tienda Afiliada | Solicitud en punto de venta (canal `COMERCIO`), sus ventas a crédito |
| `ADMIN` | Admin / Data Science | Todo + blue/green de modelos + simular caída del buró |

**Autenticación:** fuera de alcance (límite del prototipo, ADR). El rol se elige en `/ingresar`; el gateway envía `x-rol` y `x-usuario`; los endpoints sensibles usan `@Roles(...)` y responden **403** con mensaje claro. Cada evento firmado guarda `actor: { usuario, rol }`.

### 2.5 ADRs a redactar (Axl)

| ADR | Decisión |
|---|---|
| 001 | Microservicios + base de datos por servicio |
| 002 | Event streaming con Kafka (Redpanda) + Plan B HTTP |
| 003 | CQRS + Event Sourcing en el Servicio de Créditos |
| 004 | Circuit breaker + caché + rate limit (10 req/s) para el buró SOAP |
| 005 | Blue/green del modelo de scoring sin downtime |
| 006 | Logs inmutables: hash encadenado + firma digital Ed25519 |
| 007 | Despliegue activo-activo en dos regiones |
| 008 | Data residency de biometría (procesamiento local en M6) |
| 009 | Cifrado AES-256-GCM de datos financieros/PII |
| 010 | Gateway en Next.js + autenticación simulada con autorización en backend |

### 2.6 Decisiones a confirmar a las 18:30–18:35
- [ ] Única dependencia nueva: `kafkajs` (ya incluida). Cifrado/firma con `crypto` nativo de Node (sin dependencias).
- [ ] `docker compose up -d` en verde (Postgres + Redpanda) en la PC de Axl.
- [ ] Arrancar con `EVENTS_MODE=kafka` (cae solo a HTTP si Redpanda falla).
- [ ] Umbral de score para aprobación automática (propuesto: **650** sobre 300–850) y bandas A/B/C/D.

## 3. Stack
Next.js 15 + React 19 + TS + Tailwind v4 + shadcn/ui (base-ui) · recharts · sonner · react-hook-form + zod │ NestJS 10 + Prisma 5 + class-validator + Swagger + kafkajs + `crypto` nativo │ Postgres 16 (:5433) + Redpanda (:9092) en Docker.

## 4. Roles del equipo y reparto

| Persona | Código | Informe |
|---|---|---|
| **Luciana** (SM + Front) | Panel de analítica (inicio), ingreso por rol, pantallas **Scoring** (M2), **Desembolsos** (M3), **Inversionistas** (M5) y **Auditoría regulatoria** (`/modulo1/auditoria`, MVP 4) | Carátula con asistentes, adaptación del kata, acta, visión, RF, RNF, HU, backlog priorizado, planificación, sprint planning, dailys, conclusiones, bibliografía, anexos, **PDF final** con enlaces de GitHub |
| **Axl** (Arquitecto + Front + Integrador) | Contratos, Docker, setup front, tema, layout/gateway, `modules.ts`/`types.ts`/`mocks.ts`, pantallas **Créditos** (asistente de solicitud, revisión manual, mis créditos), **Cobranza** (M4), **Fraude y Educación** (M6); **único que mergea** | Fase de diseño: C4 (contexto, contenedores), **ADRs 001–010**, **diagrama de despliegue activo-activo**, **diagrama de flujo del pipeline de scoring**, **esquema de Event Sourcing**, **estrategia de circuit breaker** (insumos: Laura y Jean) |
| **Jean** (Back) | **M1 Créditos** (Sprint 1, CQRS+ES, regla de aprobación) → **M4 Cobranza** (Sprint 2) → **firma digital MVP 4** en M1 | Pasa endpoints/reglas/capturas a Elias |
| **Laura** (Back) | **M2 Scoring** (Sprint 1: fuentes, buró con circuit breaker, SHAP, blue/green) → **M5 Inversionistas** (Sprint 2) | Pasa endpoints/reglas/capturas a Elias |
| **Elias** (Back + informe: **fase de ejecución**) | **M3 Desembolsos** (desde Sprint 1, listo para MVP 2) → **M6 Identidad, Fraude y Educación** (Sprint 2) | **Fase de ejecución** del informe: por cada microservicio (M1–M6) endpoints, reglas de negocio, eventos publicados/consumidos, evidencias de Swagger, pruebas (smoke) y capturas de cada MVP logrado |

## 5. Git sin conflictos
- Ramas: `feat/luciana-panel`, `feat/luciana-scoring-ui`, `feat/axl-creditos-ui`, `feat/jean-creditos`, `feat/jean-cobranza`, `feat/laura-scoring`, `feat/laura-inversionistas`, `feat/elias-desembolsos`, `feat/elias-identidad`.
- Cada uno **solo en su carpeta**. Antes de cada PR: `git fetch; git merge origin/main` → `npm run build` → PR pequeño. Solo **Axl** mergea.

| Hora | Merge a `main` |
|---|---|
| 18:50 | Contratos congelados + `modules.ts` / `types.ts` / `mocks.ts` / `rol.ts` (Axl, Luciana) |
| 19:15 | Layout + ingreso por rol + Panel (con mocks) |
| 19:30 | M1 Créditos + M2 Scoring back y front → **MVP 1 (19:35)** |
| 20:05 | M3 Desembolsos + M4 Cobranza → **MVP 2 (20:10)** |
| 20:35 | M5 Inversionistas + M6 Identidad → **MVP 3 (20:40)** |
| 20:50 | Firma digital + pantalla de auditoría → **MVP 4 (20:55)** |
| 20:58 | Último merge · **code freeze 21:00** |

## 6. Cronograma (bloques de 15 min)

| Hora | Luciana | Axl | Jean | Laura | Elias |
|---|---|---|---|---|---|
| **18:30–18:45 Sprint 0** | Lista, acta, adaptación del kata, visión | Contratos M1–M6, `modules.ts`, roles | Lee contrato M1, modelo de eventos | Lee contrato M2, modelo de scoring | Lee contrato M3 · plantilla de la fase de ejecución |
| 18:45–19:00 | RF + RNF · `rol.ts` con 7 roles | **Congela contratos 18:50**, tipos + mocks | M1 event store + `POST /solicitudes` + proyección | M2 fuentes alternativas + seed + cálculo de score | M3 modelo + seed + adaptadores de canal |
| 19:00–19:15 | HU + backlog · ingreso por rol | Layout + asistente de solicitud (mock) | M1 consumo `score.calculado` + **regla de aprobación** | M2 buró SOAP simulado + **circuit breaker + caché** | M3 consumo `credito.aprobado` + reintentos |
| 19:15–19:30 | Panel de analítica · pantalla Scoring | Bandeja revisión manual · merges | M1 revisión manual + `/stats` + PR | M2 SHAP + **blue/green** + `/stats` + PR | M3 `/stats` + PR · ejecución: captura de M1 y M2 en Swagger |
| **19:35 MVP 1** | Demo interna + **daily 1** | smoke en `main` | | | |
| 19:35–19:50 | Pantalla Desembolsos | Pantalla Cobranza (mock) | **M4** plan de cuotas al consumir `desembolso.completado` | **M5** proyección de eventos + fondos | **Ejecución MVP 1**: endpoints, reglas, eventos y pruebas de M1 y M2 |
| 19:50–20:05 | Planificación (cronograma real) | Merges M3/M4 | M4 pagos, mora, recordatorios, acuerdos, reestructuración | M5 TIR, morosidad por segmento, flujo, exposición | **M6** fraude (biometría local, lista robada, velocidad) |
| **20:10 MVP 2** | **daily 2** · capturas | merge | PR M4 | | |
| 20:10–20:25 | Pantalla Inversionistas | Pantalla Fraude y Educación | **MVP 4**: hash encadenado + firma Ed25519 en el event store | M5 `/stats` + PR | M6 educación gamificada + bonificaciones + PR |
| 20:25–20:40 | Pantalla Auditoría (`/modulo1/auditoria`) | C4 + ADRs + pipeline de scoring + esquema ES + circuit breaker | `/auditoria/creditos/:id`, `/auditoria/verificar` + PR | Apoyo a M6 / smoke | **Ejecución MVP 2–3**: M3, M4, M5, M6 (evidencias + smoke) |
| **20:40 MVP 3** | **Decisión Plan B** | merge M5/M6 | | | |
| 20:40–20:55 | Conclusiones, bibliografía, anexos | Despliegue activo-activo · merge MVP 4 | Pruebas MVP 4 | Capturas Swagger | **Ejecución MVP 4** (auditoría firmada) + cierre de la fase de ejecución |
| **20:55 MVP 4** | **daily 3** | | | | |
| 20:55–21:10 **Cierre** | Arma y exporta el **PDF** | **Code freeze 21:00**, demo | Demo | Demo | Entrega su parte a Luciana |
| **21:10–21:20** | **Carga al LMS** | | | | |

**Vista en paralelo**
```
hora  18:30  18:45  19:00  19:15  19:30  19:45  20:00  20:15  20:30  20:45  21:00  21:10 21:20
Luc   [acta·RF ][HU·ingr][Panel·Scor][Desemb ][plan  ][Invers][Audit ][concl ][ PDF  ][LMS]
Axl   [contrat ][layout ][revisión  ][Cobranza][merge ][Fraude][C4·diag][deplo ][freeze]
Jean  [lee·ES  ][M1 cmd ][regla·rev ][M4 plan ][M4 mor][firma ][audit ][prueba][demo ]
Laura [lee     ][M2 fuen][buró·CB   ][SHAP·bg ][M5 pro][M5 TIR][M5 PR ][captur][demo ]
Elias [lee·ES  ][M3     ][M3 canales][ejec.M1-2][M6 fra][M6 edu][ejec.  ][ejec.M4][     ]
              ▲18:50 contratos ▲19:35 MVP1  ▲20:10 MVP2 ▲20:40 MVP3 ▲20:55 MVP4 ▲21:00 freeze
```

**Check de 1 min cada 15 min (Luciana):** *hecho / sigue / bloqueo* con la hora → alimenta los dailys.
**Plan B de alcance:** si a las **20:40** el MVP 3 no está en `main`, se congela en 70 % y se pule; si el MVP 4 no está a las **20:55**, se entrega 80 % con el diseño de firma documentado.

## 7. Docker
```powershell
docker compose up -d          # Postgres :5433 + Redpanda :9092
docker compose ps             # ambos healthy
.\scripts\dev-all.ps1         # o -PlanB si Redpanda falla
npm run smoke
```

## 8. Definición de Hecho
- **Back:** endpoints en Swagger · regla de negocio en backend (mensaje claro, 400/403) · evento publicado/consumido (Kafka o Plan B) · `/stats` con shape exacto del contrato · seed realista.
- **Front:** pantalla conectada (`useApi`: Skeleton → datos reales / badge "simulado") · toasts · EmptyState · regla visible · solo visible para los roles correctos.
- **Integración:** merge en `main` + `npm run build` + `npm run smoke`.
- **Informe:** captura de Swagger y de la pantalla como evidencia del MVP.

## 9. Riesgos y mitigación

| Riesgo | Mitigación |
|---|---|
| Buró lento (8–15 s) rompe el < 60 s | Circuit breaker (timeout 3 s), caché 24 h, fallback "sin buró" con penalización |
| Event Sourcing consume tiempo | Event store simple (una tabla) + una proyección; snapshots fuera de alcance |
| Redpanda no arranca | Plan B HTTP (`EVENTS_MODE=http`) ya probado con smoke |
| `/stats` se desvía del contrato | Shape exacto en contratos + smoke valida claves |
| M6 junta dos incisos | Fraude primero (bloquea aprobación); educación después (solo bonificaciones) |
| Firma digital al final | Jean la empieza a las 20:10; diseño documentado aunque falle |
| Conflictos de merge | Carpetas por dueño, PRs pequeños, horario de merges |

## 10. Documentación del entregable (checklist)
- [ ] Carátula con alumnos asistentes (Luciana)
- [ ] C4 contexto y contenedores (Axl)
- [ ] Diagrama de flujo del **pipeline de scoring** (Axl, con Laura)
- [ ] ADRs 001–010 (Axl)
- [ ] **Diseño del esquema de Event Sourcing** (Axl, con Jean)
- [ ] **Diagrama de despliegue activo-activo** (Axl)
- [ ] **Estrategia de circuit breaker** del buró (Axl, con Laura)
- [ ] **Fase de ejecución**: por microservicio, endpoints, reglas, eventos, evidencias Swagger, pruebas e imágenes de cada MVP (Elias → Luciana)
- [ ] Enlaces a los repositorios de GitHub (Luciana)
