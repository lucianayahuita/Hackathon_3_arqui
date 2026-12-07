# AGENTS.md — ms-modulo1 · Servicio Central (M1)

> Lee también el `AGENTS.md` de la raíz. **Contrato:** `contracts/modulo1.md` (manda sobre este archivo).

| Dato | Valor |
|---|---|
| Nombre real | Servicio Central (M1) *(se renombra al llegar el kata)* |
| Dueño back | **Jean** (único que edita esta carpeta) |
| Dueño front | Axl (`apps/web/app/modulo1`) |
| MVP / Sprint | MVP 1 · Sprint 1 |
| Puerto | **3001** · Swagger http://localhost:3001/docs |
| BD | Postgres `db_modulo1` en localhost:5433 (Database per Service) |
| Hito (merge a main) | **T+55 (MVP 1)** |

## Qué hace
Por definir con el kata. Hoy: CRUD de `Registro` (entidad de ejemplo) con regla de transición de estados, baja lógica, auditoría append-only y eventos.

## Modelo propuesto
`prisma/schema.prisma`: reemplazar `Registro` por la entidad real. **No tocar** `Auditoria` ni `EventoRecibido` (los usa la plantilla).

## Endpoints propuestos
Ver contrato §2. Mantener siempre: `GET /health`, `GET /stats` (**shape exacto del contrato §5**), `POST /eventos`, `GET /eventos`.

## Regla de negocio
Ver contrato §3. Va en el *service* y lanza `BadRequestException('mensaje claro')` (el front lo muestra en un toast).

## Eventos
- **Publica:** `modulo1.registro.creado`, `modulo1.registro.estado-cambiado`
- **Consume:** — → lógica en `EventosService.manejar()`
- **Plan B HTTP (EVENT_SUBSCRIBERS):** M2 (3002), M4 (3004)

## Comandos
```powershell
npm ci                 # dependencias (lockfile incluido; NO usar npm install con paquetes nuevos)
npm run db:setup       # prisma generate + db push + seed realista
npm run start:dev      # hot reload en :3001
```
Plan B sin Kafka: en `.env` poner `EVENTS_MODE=http`.

## Reglas para la IA
1. Solo edita `services/ms-modulo1/`. Nada de `apps/web`, docker ni contratos.
2. No instales dependencias nuevas sin confirmación (la única acordada es `kafkajs`).
3. Respeta el contrato; si hay que cambiarlo, avisa a Axl.
4. Query params opcionales: `@Query() dto` con `@IsOptional() @Type(() => Number)`. **Nunca** `ParseIntPipe({ optional: true })`.
5. Baja lógica (`activo=false`), nunca DELETE físico. No leer BD de otro servicio.
6. Antes de terminar: `npm run build` compila y el servicio arranca; `/stats` respeta el shape.
7. No commit/push salvo pedido. Español y estilo existente.

## Checklist
- [ ] Entidad real en `schema.prisma` + seed realista (8–15 filas)
- [ ] CRUD + validaciones (class-validator) documentadas en Swagger
- [ ] Regla de negocio en backend con mensaje claro
- [ ] Evento publicado/consumido (Kafka) y probado por Plan B (`POST /eventos`)
- [ ] `GET /stats` con el shape EXACTO del contrato
- [ ] `npm run smoke` en verde para este servicio
- [ ] Endpoints, reglas y evidencias (capturas Swagger) enviadas a **Elias** para el informe
- [ ] PR a `main` antes de T+55 (MVP 1)
