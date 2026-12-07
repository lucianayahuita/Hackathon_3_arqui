# ADR-004: Plan B HTTP para eventos

- **Estado:** Propuesto (borrador del esqueleto) · **Autor:** Axl
- **Atributos:** Disponibilidad, tolerancia a fallos

## Contexto
En la hackathon anterior Redpanda no arrancó en Windows; no podemos perder el MVP por la mensajería.

## Decisión
Si Kafka no está disponible, el productor envía el MISMO sobre por `POST /eventos` a los suscriptores (`EVENT_SUBSCRIBERS`). El consumo es idempotente por `id`.

## Consecuencias
✅ El flujo crítico funciona siempre. ⚠️ Acoplamiento temporal al usar HTTP; se documenta como degradación.

## Evidencia en el prototipo
`EVENTS_MODE`, `POST /eventos`, `ModoChip` en el front, `npm run smoke`.
