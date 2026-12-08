# AGENTS.md — ms-modulo2 · Motor de Scoring

> Lee también el `AGENTS.md` de la raíz. **Contrato:** `contracts/modulo2.md` (manda sobre este archivo).

| Dato | Valor |
|---|---|
| Nombre real | **Motor de Scoring** (microservicio independiente, exigido por el kata) |
| Dueño back | **Laura** (única que edita esta carpeta) |
| Dueño front | Luciana (`app/modulo2`) |
| MVP / Sprint | **MVP 1** · Sprint 1 |
| Puerto | **3002** · Swagger http://localhost:3002/docs |
| BD | Postgres `db_modulo2` |
| Hito | PR **19:30 (MVP 1)** |

## Qué hace
Calcula un **score crediticio explicable (300–850)** a partir de **fuentes alternativas** (servicios públicos: luz, agua, telefonía; billeteras digitales; e-commerce; recargas móviles) y del **buró de crédito** (SOAP legado simulado). Protege la integración con el buró con **circuit breaker + caché + rate limit** y permite **actualizar el modelo sin downtime (blue/green)**.

## Modelo propuesto (Prisma)
- `ModeloScoring`: `id`, `version` (ej. `v1.0`, `v1.1`), `ranura` (`AZUL` | `VERDE`), `activo` (solo uno `true`), `pesos` (JSON por variable), `intercepto`, `umbral`, `creadoEn`, `activadoEn?`.
- `PerfilAlternativo` (seed por documento): `documento`, `pagoServiciosPct`, `antiguedadTelefoniaMeses`, `recargasMes`, `transaccionesBilletera`, `comprasEcommerce`, `devolucionesEcommerce`.
- `CacheBuro`: `documento`, `respuesta` (JSON), `fecha`, `expiraEn` (24 h).
- `DecisionScore`: `id`, `solicitudId`, `documento`, `score`, `banda`, `shap` (JSON `[{variable, valor, aporte}]`), `entradas` (JSON), `modeloVersion`, `fuenteBuro` (`EN_VIVO` | `CACHE` | `SIN_BURO`), `duracionMs`, `fecha`.
- `BonoEducacion`: `documento`, `puntos`.

## Endpoints propuestos
| Método | Ruta | Rol | Descripción |
|---|---|---|---|
| POST | `/scores` | interno/ADMIN | Calcula el score de un documento (también se dispara por evento) |
| GET | `/scores` · `/scores/:solicitudId` | ANALISTA, SUPERINTENDENCIA | Decisiones con SHAP |
| GET | `/modelos` | ANALISTA, SUPERINTENDENCIA, ADMIN | Ranuras azul/verde y versión activa |
| POST | `/modelos` | **ADMIN** | Despliega nueva versión en la ranura **inactiva** |
| POST | `/modelos/activar` | **ADMIN** | Cambio atómico de ranura (las solicitudes en curso terminan con su versión) |
| POST | `/modelos/rollback` | **ADMIN** | Vuelve a la ranura anterior |
| GET | `/buro/estado` | todos los internos | `{ estado: CERRADO|ABIERTO|SEMIABIERTO, fallos, proximoIntento, cacheHits, llamadasPorSegundo }` |
| POST | `/buro/simulacion` | **ADMIN** | `{ caido: bool, latenciaMs }` para demostrar el circuit breaker |
| POST | `/simulador/buro` | — | **Buró simulado** SOAP/XML (latencia 8–15 s, fallos aleatorios) |
| GET | `/sesgo` | SUPERINTENDENCIA | Reporte de sesgo demográfico (simulado; el modelo no usa edad ni género) |
| GET | `/health` · `/stats` · `POST /eventos` · `GET /eventos` | — | De la plantilla |

## Reglas de negocio
- **RN-2.1** Score = logística sobre variables normalizadas con los pesos del **modelo activo**; rango 300–850; bandas A ≥ 750, B ≥ 650, C ≥ 550, D < 550.
- **RN-2.2** SHAP: aporte de cada variable = `peso × (valor − media)`; se guardan y publican (explicabilidad).
- **RN-2.3** Circuit breaker propio: timeout **3 s**; 3 fallos seguidos → `ABIERTO` 15 s → `SEMIABIERTO` (1 prueba) → `CERRADO`. Rate limit **10 req/s** (token bucket). Con el circuito abierto: usa `CacheBuro` (24 h) o `SIN_BURO` con penalización de −40 puntos.
- **RN-2.4** El pipeline nunca supera **60 s** (objetivo < 5 s gracias al breaker).
- **RN-2.5** Blue/green: solo se activa una ranura con versión válida; activar la ya activa → 400. Cada decisión guarda `modeloVersion`.
- **RN-2.6** Bono de educación suma hasta +30 puntos.
- **RN-2.7** No se usan variables demográficas protegidas.

## Eventos
- **Consume:** `creditos.solicitud.recibida` → calcula score; `educacion.curso.completado` → acumula bono.
- **Publica:** `scoring.score.calculado` (`datos: {solicitudId, score, banda, shap, entradas, modeloVersion, fuenteBuro, duracionMs}`) → M1; `scoring.modelo.activado`.
- **Plan B (`EVENT_SUBSCRIBERS`):** `http://localhost:3001`.

## `/stats` (shape base + extras)
Base + `scorePromedio`, `porBanda` (`[{nombre, cantidad}]`), `modeloActivo`, `estadoBuro`, `cacheHitPct`, `duracionMediaMs`.

## Comandos
```powershell
npm ci; npm run db:setup; npm run start:dev
```

## Reglas para la IA
1. Solo edita `services/ms-modulo2/`. 2. **Sin dependencias nuevas**: el circuit breaker, el rate limit y la caché se implementan a mano (clase `CircuitBreaker` en `src/buro/`). 3. Respeta el contrato. 4. No commit/push salvo pedido.

## Checklist
- [ ] Seed: 2 modelos (`v1.0` azul activo, `v1.1` verde), 15 perfiles alternativos realistas
- [ ] Cálculo de score + SHAP + bandas
- [ ] Buró SOAP simulado + **circuit breaker + caché + rate limit** + `/buro/estado`
- [ ] Consumo de `creditos.solicitud.recibida` → publica `scoring.score.calculado`
- [ ] **Blue/green**: `/modelos`, `/modelos/activar`, `/modelos/rollback`
- [ ] `/stats` con shape exacto · PR **19:30**
- [ ] Endpoints, reglas y capturas → **Elias** (fase de ejecución) · parámetros del breaker y flujo del pipeline → **Axl** (diseño)
