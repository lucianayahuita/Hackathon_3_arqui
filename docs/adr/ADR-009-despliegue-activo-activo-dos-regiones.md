# ADR-009: Despliegue Activo-Activo en Dos Regiones Geográficas Nacionales

- **Estado:** Aceptado · **Autor:** Axl
- **Atributos:** Alta disponibilidad, continuidad ante desastres (DR), data residency

## Contexto
NeoLend proyecta más de 2 millones de solicitantes en el primer año (300% de crecimiento anual) y debe operar en modo activo-activo en dos regiones geográficas manteniendo los datos biométricos dentro del país.

## Decisión
Desplegar dos regiones activas (**Región A y Región B dentro del territorio nacional**) detrás de balanceo global DNS/Anycast, cada una con cluster Kubernetes (Gateway + M1..M6), Kafka replicado (MirrorMaker 2) y PostgreSQL replicado con TLS 1.3 y cifrado AES-256.

## Consecuencias
✅ Continuidad operativa ante la caída completa de una región cumpliendo data residency. ⚠️ Exige consumo de eventos idempotente (`EventoRecibido`) e idempotencia por `creditoId` en desembolsos.

## Evidencia en el prototipo
`docs/diagramas.md` (§6 Despliegue Activo-Activo), `docker-compose.yml`.
