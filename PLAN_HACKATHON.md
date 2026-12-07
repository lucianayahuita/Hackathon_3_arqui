# PLAN_HACKATHON.md — Hackathon 3 · Arquitectura de Software

> **BORRADOR GENÉRICO** (sin kata). Módulos M1–M6 y horario relativo **T0** = hora de inicio.
> Al recibir el kata: completar §1–§2, reemplazar T0 por la hora real y congelar contratos a T+20.
> Scrum Master: **Luciana** · Arquitecto/Integrador: **Axl** · Back: **Jean, Laura, Elias**.

---

## 1. MVPs y ponderación

| MVP | % acumulado | Alcance (del kata) | Servicios | Sprint | Hito |
|---|---|---|---|---|---|
| MVP 1 | 60 % | *por definir* | M1 (central) + M2 | Sprint 1 | **T+60** |
| MVP 2 | 70 % | | M3 | Sprint 2 | **T+90** |
| MVP 3 | 80 % | | M4 + M5 | Sprint 2 | **T+100** |
| MVP 4 | 100 % | | M6 (+ bonus) | Sprint 2 | **T+115** |

Regla de oro: **los MVP se entregan en orden**; no se integra el siguiente si el anterior no funciona en `main`.

## 2. Arquitectura

| Servicio | Nombre real | MVP | Persistencia | Puerto | Back | Front |
|---|---|---|---|---|---|---|
| ms-modulo1 | *(central)* | 1 | Postgres `db_modulo1` | 3001 | Jean | Axl |
| ms-modulo2 | | 1 | Postgres `db_modulo2` | 3002 | Laura | Luciana |
| ms-modulo3 | | 2 | Postgres `db_modulo3` | 3003 | Elias | Luciana |
| ms-modulo4 | | 3 | Postgres / TimescaleDB `db_modulo4` | 3004 | Jean | Axl |
| ms-modulo5 | | 3 | Postgres `db_modulo5` | 3005 | Laura | Luciana |
| ms-modulo6 | | 4 | Postgres `db_modulo6` | 3006 | Elias | Axl |
| *(Panel de analítica)* | — | todos | — (agrega `GET /stats`) | 3000 | — | Luciana |

**Flujo de eventos**
```
M1 ──modulo1.registro.creado / estado-cambiado──▶ M2, M4
M3 ──modulo3.registro.creado / estado-cambiado──▶ M5, M6
Plan B: mismo sobre por POST /eventos (EVENT_SUBSCRIBERS)
```

**Flujo crítico (MVP 1):** Usuario → Web → `POST /api/m1/registros` → regla en M1 → BD M1 + auditoría → evento → M2 reacciona → Panel refleja en `/stats`.

**ADRs a redactar (Axl):** 001 Microservicios + BD por servicio · 002 Kafka/Redpanda · 003 Gateway en Next.js · 004 Plan B HTTP · 005+ las que pida el kata (persistencia políglota, series de tiempo, caché…). Borradores en `docs/adr/`.

**Decisiones a confirmar en T+0–5:**
- [ ] Única dependencia nueva acordada: `kafkajs` (ya incluida en el esqueleto).
- [ ] Imágenes docker descargadas (`.\scripts\docker-pull.ps1`) y `docker compose up -d` en verde en las 5 PCs (o al menos en la de Axl).
- [ ] Plan B: ¿arrancamos con `EVENTS_MODE=kafka` (cae a HTTP solo) o directo `http`?
- [ ] ¿Algún servicio necesita TimescaleDB/otra BD (persistencia políglota)?

## 3. Stack
Next.js 15 + React 19 + TS + Tailwind v4 + shadcn/ui · recharts · sonner · react-hook-form + zod │ NestJS 10 + Prisma 5 + class-validator + Swagger + kafkajs │ Postgres 16 (:5433) + Redpanda (:9092) en Docker.

## 4. Roles y reparto

| Persona | Código | Informe |
|---|---|---|
| **Luciana** (SM + Front) | Panel de analítica, ingreso por rol, pantallas M2, M3, M5 | Carátula, adaptación del kata, acta, visión, RF, RNF, HU, backlog, planificación, sprint planning, dailys, conclusiones, bibliografía, anexos, **PDF final** |
| **Axl** (Arquitecto + Front + Integrador) | Contratos, Docker, setup front, tema, layout, gateway, pantallas M1, M4, M6, **merges** | C4, ADRs, despliegue en nube |
| **Jean** (Back) | M1 (Sprint 1) → M4 (Sprint 2) | Pasa endpoints/reglas a Elias |
| **Laura** (Back) | M2 (Sprint 1) → M5 (Sprint 2) | Pasa endpoints/reglas a Elias |
| **Elias** (Back + informe técnico) | M3 (Sprint 1–2) → M6 (Sprint 2) | Ejecución técnica por servicio, evidencias Swagger, pruebas, secuencia, modelo de datos |

## 5. Git sin conflictos
- Ramas: `feat/luciana-panel`, `feat/axl-layout`, `feat/jean-m1`, `feat/laura-m2`, `feat/elias-m3`, … Cada uno **solo en su carpeta**.
- Antes de cada PR: `git fetch; git merge origin/main` → `npm run build` → PR pequeño. Solo **Axl** mergea.

| Hora | Merge a `main` |
|---|---|
| T+20 | Contratos congelados + `modules.ts`/`types.ts` (Axl) |
| T+45 | Ingreso por rol + layout (Luciana, Axl) |
| T+55 | M1 + M2 back y front → **MVP 1** |
| T+85 | M3 → **MVP 2** |
| T+95 | M4 + M5 → **MVP 3** |
| T+110 | M6 → **MVP 4** |
| T+118 | Último merge · **code freeze T+120** |

## 6. Cronograma (bloques de 15 min)

| Bloque | Luciana | Axl | Jean | Laura | Elias |
|---|---|---|---|---|---|
| **T+0–15 Sprint 0** | Lee kata, acta, adaptación del kata, visión | Mapeo MVP→servicios, contratos, `modules.ts` | Lee contrato M1, modelo Prisma | Lee contrato M2, modelo | Lee contrato M3, modelo |
| T+15–30 | RF + RNF · roles reales en `rol.ts` | **Congela contratos T+20**, tipos+mocks, tema | M1 CRUD + seed | M2 CRUD + seed | M3 CRUD + seed |
| T+30–45 | HU + backlog · pantalla M2 (mock) | Layout/sidebar · pantalla M1 (mock) | M1 regla + evento | M2 consumo evento + regla | M3 regla · plantilla informe técnico |
| T+45–60 | Panel de analítica (stats reales) · sprint planning | Merges + integración MVP1 | `/stats` + Swagger + PR | `/stats` + Swagger + PR | Evidencias M1/M2 |
| **T+60 MVP 1** | demo interna + daily 1 | smoke en `main` | | | |
| T+60–75 | Pantalla M3 | C4 + ADRs · pantalla M4 | M4 modelo + consumo | M5 modelo + consumo | M3 evento + PR |
| T+75–90 | Pantalla M5 · daily 2 | Pantalla M4 conectada | M4 regla + stats | M5 regla + stats | Secuencia + modelo de datos |
| **T+90 MVP 2** | | merge M3 | PR M4 | PR M5 | |
| T+90–100 | Capturas · planificación/cronograma real | Merge M4/M5 · pantalla M6 | Apoyo M6 / pruebas | Smoke + pruebas | M6 CRUD + evento |
| **T+100 MVP 3** | **Decisión Plan B** | | | | |
| T+100–115 | Conclusiones, bibliografía, anexos | Despliegue nube · M6 front | Apoyo M6 | Apoyo informe (capturas) | M6 regla + stats + PR |
| **T+115 MVP 4** | daily 3 | último merge | | | |
| T+115–120 **Cierre** | Arma y exporta el **PDF** | **Code freeze**, demo | Demo back | Demo back | Informe técnico final |

**Vista en paralelo**
```
min   0    15    30    45    60    75    90   100   115  120
Luc   [kata·acta][RF/RNF][HU·M2][Panel ][M3   ][M5  ][capt][concl ][PDF]
Axl   [contratos ][types][layout][merge ][C4·M4][M4  ][M6  ][desp  ][frz]
Jean  [lee ][M1 CRUD ][M1 regla][stats ][M4   ][M4  ][apoyo M6     ][demo]
Laura [lee ][M2 CRUD ][M2 event][stats ][M5   ][M5  ][smoke][apoyo ][demo]
Elias [lee ][M3 CRUD ][M3 regla][evid. ][M3 ev][diag][M6       ][inf ]
           ▲T+20 contratos   ▲T+60 MVP1  ▲T+90 MVP2 ▲T+100 MVP3 ▲T+115 MVP4
```

**Check de 1 min cada 15 min (Luciana):** cada uno dice *hecho / sigue / bloqueo*. Se anota con la hora (alimenta los dailys del informe).
**Plan B de alcance:** si a **T+100** el MVP 4 no va, se congela en 80 % y se dedica el resto a pulir MVP 1–3, informe y demo.

## 7. Docker
```powershell
.\scripts\docker-pull.ps1     # EL DÍA ANTERIOR
docker compose up -d          # Postgres :5433 + Redpanda :9092
docker compose ps             # ambos healthy
.\scripts\dev-all.ps1         # o -PlanB si Redpanda falla
```
Consola Kafka opcional: `docker compose --profile tools up -d` → http://localhost:8080. Demo containerizada: `docker compose --profile full up -d --build`.

## 8. Definición de Hecho
- **Back:** endpoints en Swagger · regla de negocio en backend con mensaje claro · evento publicado/consumido (Kafka o Plan B) · `/stats` con shape exacto · seed realista.
- **Front:** pantalla conectada con `useApi` (Skeleton → datos reales / badge simulado) · toasts · EmptyState · regla visible.
- **Integración:** merge en `main` + `npm run build` + `npm run smoke` en verde.
- **Informe:** captura de Swagger y de pantalla en el informe.

## 9. Riesgos y mitigación

| Riesgo | Mitigación |
|---|---|
| Redpanda no arranca (Windows) | Config probada en compose · `EVENTS_MODE=http` (Plan B) probado con smoke |
| Docker tarda en descargar | `docker-pull.ps1` el día anterior |
| `/stats` se desvía del contrato | Shape exacto en cada contrato + smoke valida claves |
| Conflictos de merge | Carpetas por dueño, PRs pequeños, `git merge origin/main` antes |
| Front de otro no aparece | Merges frecuentes a horas fijas (§5) |
| Query opcional → 400 | DTO con `@IsOptional() @Type(() => Number)` (ya en la plantilla) |
| MVP 4 no llega | Decisión a T+100: pulir 80 % |
| Lockfiles/instalación | Lockfiles incluidos → `npm ci` |

## 10. Qué preparar ANTES
- [ ] Todos: `git clone`, `npm ci` en su(s) servicio(s) y en `apps/web`, `.\scripts\docker-pull.ps1`.
- [ ] Axl: probar `docker compose up -d` + `.\scripts\dev-all.ps1` + `npm run smoke` en su PC.
- [ ] **Ensayo de 45 min con el kata anterior**: 15 min mapeo/contratos, 20 min un CRUD + evento por back y una pantalla por front, 10 min merge + smoke.
- [ ] Luciana: plantilla del informe (carátula, índice, secciones vacías) lista en Word/Docs.
