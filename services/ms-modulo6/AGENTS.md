# AGENTS.md — ms-modulo6 · Identidad, Fraude y Educación

> Lee también el `AGENTS.md` de la raíz. **Contrato:** `contracts/modulo6.md` (manda sobre este archivo).

| Dato | Valor |
|---|---|
| Nombre real | **Servicio de Identidad, Fraude y Educación** (contexto "confianza del cliente") |
| Dueño back | **Elias** (único que edita esta carpeta) |
| Dueño front | Axl (`app/modulo6`) |
| MVP / Sprint | **MVP 3** · Sprint 2 |
| Puerto | **3006** · Swagger http://localhost:3006/docs |
| BD | Postgres `db_modulo6` (datos biométricos **solo aquí**, en el país) |
| Hito | PR **20:35 (MVP 3)** |

## Qué hace
1. **Detección de fraude en tiempo real** durante la solicitud: compara la **huella biométrica del documento** con la base local de **identidades robadas** y aplica reglas de velocidad/dispositivo. Cumple **data residency**: la biometría se procesa localmente, sin servicios cloud extranjeros.
2. **Educación financiera gamificada**: cursos con puntos, niveles e insignias; completar cursos **mejora el score** (evento a Scoring) y da **bonificación en la tasa** (evento a Créditos).

## Modelo propuesto (Prisma)
- `IdentidadRobada`: `id`, `documentoHash` (SHA-256), `plantillaBiometrica` (vector simulado, cifrado AES-256-GCM), `fuente`, `reportadaEn`.
- `VerificacionFraude`: `id`, `solicitudId`, `documentoHash`, `similitudMax`, `coincidencias` (JSON), `reglasActivadas` (JSON), `riesgo` (`BAJO` | `MEDIO` | `ALTO`), `duracionMs`, `fecha`.
- `Curso`: `id`, `titulo`, `modulos`, `puntos`, `bonoScore`, `bonoTasaPct`, `activo`.
- `ProgresoCurso`: `id`, `documento`, `cursoId`, `avancePct`, `completadoEn?`, `puntos`.
- `PerfilGamificado`: `documento`, `puntosTotales`, `nivel` (`BRONCE` | `PLATA` | `ORO`), `insignias` (JSON).

## Endpoints propuestos
| Método | Ruta | Rol | Descripción |
|---|---|---|---|
| POST | `/fraude/verificar` | interno/ADMIN | Verifica una solicitud (también por evento) |
| GET | `/fraude/verificaciones` | ANALISTA, ADMIN | Lista (query: `riesgo`) |
| GET | `/fraude/verificaciones/:solicitudId` | ANALISTA | Detalle con coincidencias y reglas |
| POST | `/fraude/identidades-robadas` | ANALISTA, ADMIN | Reporta identidad robada |
| GET | `/cursos` | SOLICITANTE, ADMIN | Catálogo |
| POST | `/cursos/:id/progreso` | **SOLICITANTE** | Avanza un módulo; al 100 % publica eventos |
| GET | `/perfil` | SOLICITANTE | Puntos, nivel, insignias, bonificaciones del `x-usuario` |
| GET | `/ranking` | SOLICITANTE, ADMIN | Top de puntos (gamificación) |
| GET | `/health` · `/stats` · `POST /eventos` · `GET /eventos` | — | De la plantilla |

## Reglas de negocio
- **RN-6.1** Similitud biométrica (coseno sobre el vector simulado) ≥ 0.90 con una identidad robada → riesgo `ALTO`.
- **RN-6.2** Velocidad: ≥ 3 solicitudes del mismo documento o dispositivo en 10 min → `MEDIO` (`ALTO` si además hay coincidencia parcial ≥ 0.75).
- **RN-6.3** Verificación en < 2 s; resultado publicado siempre (también `BAJO`).
- **RN-6.4** La biometría **nunca** sale de este servicio: los eventos solo llevan `riesgo`, `similitudMax` y reglas, nunca la plantilla.
- **RN-6.5** Un curso solo se completa una vez por persona; al completarlo suma puntos, sube de nivel y publica bonificaciones (máx. bono de tasa acumulado: 3 puntos porcentuales).

## Eventos
- **Consume:** `creditos.solicitud.recibida` → verifica fraude.
- **Publica:** `fraude.verificacion.completada` (`datos: {solicitudId, riesgo, similitudMax, reglas}`) → M1; `educacion.curso.completado` (`{documento, cursoId, bonoScore}`) → M2; `educacion.bonificacion.otorgada` (`{documento, bonoTasaPct}`) → M1.
- **Plan B (`EVENT_SUBSCRIBERS`):** `http://localhost:3001,http://localhost:3002`.

## `/stats` (shape base + extras)
Base (`porEstado` = verificaciones por riesgo con `{nombre, cantidad}`) + `fraudesDetectados`, `tasaFraudePct`, `cursosCompletados`, `usuariosActivos`, `porNivel` (`[{nombre, cantidad}]`).

## Comandos
```powershell
npm ci; npm run db:setup; npm run start:dev
```

## Reglas para la IA
1. Solo edita `services/ms-modulo6/`. 2. Sin dependencias nuevas (similitud y cifrado con código propio y `crypto`). 3. No exponer datos biométricos en respuestas ni eventos. 4. Respeta el contrato. 5. No commit/push salvo pedido.

## Checklist
- [ ] Seed: 20 identidades robadas, 6 cursos, 10 perfiles con progreso
- [ ] Fraude: similitud + reglas de velocidad → publica `fraude.verificacion.completada`
- [ ] Educación: progreso, puntos, niveles, insignias → publica bonificaciones
- [ ] `/stats` con shape exacto · PR **20:35**
- [ ] Documentar data residency (insumo para ADR-008) → **Axl**
