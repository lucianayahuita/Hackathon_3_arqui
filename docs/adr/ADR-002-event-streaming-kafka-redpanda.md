# ADR-002: Event streaming con Kafka (Redpanda)

- **Estado:** Propuesto (borrador del esqueleto) · **Autor:** Axl
- **Atributos:** Desacoplamiento, escalabilidad, disponibilidad

## Contexto
El kata pide event streaming; los módulos reaccionan a hechos de otros sin acoplarse.

## Decisión
Redpanda (API Kafka, sin Zookeeper, un binario) + kafkajs. Topics `<modulo>.<entidad>.<accion>` y un sobre común {id, tipo, origen, fecha, datos}.

## Consecuencias
✅ Productor no conoce consumidores; reproceso posible. ⚠️ Infra extra en Windows → ver ADR-004.

## Evidencia en el prototipo
`EventosService`, `docker-compose.yml` (redpanda), `GET /eventos`.
