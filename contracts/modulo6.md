# Contrato — Identidad, Fraude y Educación (`ms-modulo6`)

> Dueño del contrato: **Axl** · Dueño back: **Elias** · Dueño front: **Axl** (`app/modulo6`)
> Estado: `CONGELADO` (alineado a `main` · MVP 3). Cambios solo acordados con Axl.

| Dato | Valor |
|---|---|
| MVP | **MVP 3** (80% — Incisos VII y VIII + Contexto c: data residency biométrico local) |
| Puerto | `3006` · Gateway `/api/m6/*` |
| Base de datos | `db_modulo6` (PostgreSQL 16 · Biometría 100% local en el país) |
| Swagger | http://localhost:3006/docs |

## 1. Entidades (Prisma)

- `IdentidadRobada`: `id`, `documentoHash` (SHA-256), `plantillaBiometrica` (vector simulado cifrado **AES-256-GCM**), `fuente`, `reportadaEn`.
- `VerificacionFraude`: `id`, `solicitudId`, `documentoHash`, `similitudMax`, `coincidencias` (JSON), `reglasActivadas` (JSON), `riesgo` (`BAJO` \| `MEDIO` \| `ALTO`), `duracionMs`, `fecha`.
- `Curso`: `id`, `titulo`, `modulos`, `puntos`, `bonoScore`, `bonoTasaPct`, `activo`.
- `ProgresoCurso`: `id`, `documento`, `cursoId`, `avancePct`, `completadoEn?`, `puntos`.
- `PerfilGamificado`: `documento`, `puntosTotales`, `nivel` (`BRONCE` \| `PLATA` \| `ORO`), `insignias` (JSON).

## 2. Endpoints (cabeceras `x-rol` y `x-usuario`)

| Método | Ruta | Roles permitidos | Descripción |
|---|---|---|---|
| POST | `/fraude/verificar` | interno, `ADMIN` | Verifica una solicitud (también por evento) |
| GET | `/fraude/verificaciones` | `ANALISTA`, `ADMIN` | Lista (`?riesgo=`) |
| GET | `/fraude/verificaciones/:solicitudId` | `ANALISTA` | Detalle con coincidencias y reglas activadas |
| POST | `/fraude/identidades-robadas` | `ANALISTA`, `ADMIN` | Reporta identidad robada |
| GET | `/cursos` | `SOLICITANTE`, `ADMIN` | Catálogo de cursos gamificados |
| POST | `/cursos/:id/progreso` | `SOLICITANTE` | Avanza un módulo; al 100% publica bonificaciones |
| GET | `/perfil` | `SOLICITANTE` | Puntos, nivel, insignias y bonificaciones del `x-usuario` |
| GET | `/ranking` | `SOLICITANTE`, `ADMIN` | Ranking de puntos (gamificación) |
| GET | `/health` · `/stats` · `POST /eventos` · `GET /eventos` | — | Plantilla base |

## 3. Reglas de negocio (SIEMPRE en el backend)

- **RN-6.1**: Similitud biométrica (coseno sobre vector local) `≥ 0.90` contra `IdentidadRobada` → riesgo `ALTO` (bloquea crédito en M1).
- **RN-6.2**: Regla de velocidad: `≥ 3` solicitudes del mismo documento/dispositivo en 10 min → `MEDIO` (`ALTO` si además hay coincidencia `≥ 0.75`).
- **RN-6.3**: Verificación en `< 2 s`; el resultado se publica siempre (incluso `BAJO`).
- **RN-6.4 (Data Residency)**: La plantilla biométrica **nunca** sale de este servicio ni se envía a APIs extranjeras; eventos y respuestas solo exponen `riesgo`, `similitudMax` y `reglas`.
- **RN-6.5**: Un curso solo se completa una vez por persona; al 100% suma puntos, actualiza nivel e insignias y publica bonificaciones (tope acumulado de bono de tasa: **3 puntos porcentuales**).

## 4. Eventos

- **Consume:** `creditos.solicitud.recibida` → verifica fraude.
- **Publica:**
  - `fraude.verificacion.completada` (`{ solicitudId, riesgo, similitudMax, reglas }`) → M1.
  - `educacion.curso.completado` (`{ documento, cursoId, bonoScore }`) → M2.
  - `educacion.bonificacion.otorgada` (`{ documento, bonoTasaPct }`) → M1.
- **Plan B (`EVENT_SUBSCRIBERS`):** `http://localhost:3001,http://localhost:3002`.

## 5. `GET /stats` — SHAPE EXACTO

```json
{
  "servicio": "Identidad, Fraude y Educación",
  "modulo": "modulo6",
  "total": 24,
  "activos": 24,
  "porEstado": [
    { "nombre": "BAJO", "cantidad": 18 },
    { "nombre": "MEDIO", "cantidad": 4 },
    { "nombre": "ALTO", "cantidad": 2 }
  ],
  "montoTotal": 2,
  "eventosRecibidos": 20,
  "ultimaActualizacion": "2026-12-08T18:50:00.000Z",
  "fraudesDetectados": 2,
  "tasaFraudePct": 8.3,
  "cursosCompletados": 14,
  "usuariosActivos": 10,
  "porNivel": [
    { "nombre": "BRONCE", "cantidad": 4 },
    { "nombre": "PLATA", "cantidad": 4 },
    { "nombre": "ORO", "cantidad": 2 }
  ]
}
```
