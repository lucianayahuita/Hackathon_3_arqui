# Hackathon 3 · Arquitectura de Software

Esqueleto de microservicios orientado a eventos (NestJS + Prisma + Redpanda/Kafka + Next.js como gateway).

- Plan del día: [PLAN_HACKATHON.md](PLAN_HACKATHON.md)
- Reglas para IA y dueños por carpeta: [AGENTS.md](AGENTS.md)
- Contratos: [contracts/](contracts/) · Diagramas y ADRs: [docs/](docs/)

## Arranque rápido

```powershell
.\scripts\docker-pull.ps1   # una vez (día anterior)
.\scripts\dev-all.ps1       # BD + Redpanda → db:setup → 6 servicios → front (http://localhost:3000)
npm run smoke               # verificación de punta a punta
```

| Servicio | Puerto | Swagger |
|---|---|---|
| Front + Gateway | 3000 | — |
| ms-modulo1..6 | 3001..3006 | http://localhost:300N/docs |
| Postgres | 5433 | usuario/clave `hack` |
| Redpanda (Kafka) | 9092 | consola opcional :8080 (`--profile tools`) |
