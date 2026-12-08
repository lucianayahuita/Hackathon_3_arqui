# ADR-006: CQRS, Event Sourcing y Firma Digital Ed25519 en Créditos (`ms-modulo1`)

- **Estado:** Aceptado · **Autor:** Axl (con Jean)
- **Atributos:** Auditabilidad regulatoria (10 años), integridad criptográfica, no repudio

## Contexto
La Superintendencia de Bancos exige trazabilidad inmutable de cada decisión de crédito (entradas, pesos/versión del modelo, decisión y actor) durante 10 años, con firma digital verificable.

## Decisión
Concentrar el Event Store en `ms-modulo1` (`EventoCredito`, estrictamente append-only con `@@unique([streamId, version])`) y mantener la proyección de lectura `SolicitudVista` (reconstruible vía `POST /proyecciones/reconstruir`). En MVP 4 cada evento se encadena con `SHA-256` (`hashPrevio → hash`) y se firma con **Ed25519** (`crypto` nativo), exponiendo `/auditoria/creditos/:id`, `/auditoria/verificar` y `/auditoria/clave-publica`.

## Consecuencias
✅ Una sola fuente de verdad inmutable cubre MVP 1 y MVP 4 sin duplicar servicios de auditoría. ⚠️ Ningún endpoint puede ejecutar UPDATE ni DELETE sobre `EventoCredito`.

## Evidencia en el prototipo
`contracts/modulo1.md`, `docs/diagramas.md` (§5 Esquema Event Sourcing).
