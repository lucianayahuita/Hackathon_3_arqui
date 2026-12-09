# M4 — Servicio de Cobranza

Backend de Jean conforme a `contracts/modulo4.md` y ambos `AGENTS.md`. Puerto 3004, Swagger `/docs`, base propia `db_modulo4`. No se modifica el frontend.

## Funcionalidades

- Consumo idempotente de `desembolsos.desembolso.completado`: un plan por creditoId, incluso si se repite con otro id de evento. El recibo y el plan se guardan en la misma transacción.
- Plan francés con tasa nominal anual en porcentaje (18 significa 18 %), tasa mensual anual/12 y cálculos en centavos. Ajuste final de capital sin perder centavos. Fechas UTC y fin de mes limitado al último día válido.
- Pagos con excedente hacia las cuotas siguientes; no se acepta dinero por encima de la deuda restante. UUID `referencia` opcional para reintentos idempotentes. Bloqueo por plan para evitar pagos simultáneos que excedan el saldo. Todas las cuotas pagadas cancelan el plan.
- Mora por días UTC. WhatsApp a -3 días, SMS al vencimiento y email desde +5 días, con seguimiento del gestor registrado. La mensajería es simulada: no se envían mensajes reales. Cada recordatorio automático se registra una sola vez por cuota/canal.
- Revisión automática de mora cada minuto; desactivar con `RECORDATORIOS_AUTOMATICOS=false`. `/mora/procesar` permite simular fechas futuras sin que el reloj real haga retroceder el estado.
- Acuerdos solo en mora; reestructuración solo EN_MORA y rol COBRANZA, máximo una por crédito. Conserva las cuotas anteriores con activo=false. No se capitalizan intereses futuros: se consideran capital pendiente e interés vencido impago, imputando pagos primero a interés.
- Reporte de buró como snapshot del estado actual, identificado por periodo YYYY-MM (predeterminado: mes UTC actual). El prototipo no reconstruye estados históricos de periodos anteriores.
- `/stats` con las claves exactas del contrato. moraPct es saldo vencido / saldo total pendiente; recuperadoMes suma pagos del mes UTC actual.
- Outbox persistente en la misma transacción que el pago, vencimiento o reestructuración. Publica por Kafka o intenta HTTP y reintenta sin cambiar el id del sobre. El receptor debe ser idempotente. Con HTTP se confirma solo cuando todos los suscriptores configurados responden 2xx.

## Endpoints y permisos

| Método | Ruta | Roles |
|---|---|---|
| GET | /planes | COBRANZA, ADMIN |
| GET | /planes/mios | SOLICITANTE (solo su usuario) |
| GET | /planes/:id | COBRANZA, ADMIN |
| POST | /pagos | SOLICITANTE (solo sus cuotas), COBRANZA |
| POST | /mora/procesar | COBRANZA, ADMIN |
| POST | /planes/:id/recordatorio | COBRANZA |
| POST | /planes/:id/acuerdos | COBRANZA |
| POST | /planes/:id/reestructurar | COBRANZA |
| POST | /reportes/buro | COBRANZA, ADMIN |

Cabeceras `x-rol` y `x-usuario` obligatorias en estos endpoints. `/health`, `/stats` y `/eventos` mantienen las rutas de integración de la plantilla.

Ejemplos de cuerpos:

```json
{ "cuotaId": 1, "monto": 100, "canal": "BILLETERA", "referencia": "46a55280-5021-4b58-9167-73eadc55a0b0" }
```

```json
{ "plazoMeses": 12, "detalle": "Reestructuración acordada con el cliente" }
```

Un acuerdo acepta `detalle` y/o `monto`; un recordatorio acepta `canal` y `mensaje` opcional.

## Arranque y pruebas

```powershell
# Infraestructura desde la raíz
docker compose up -d postgres redpanda
# Dentro de services/ms-modulo4, con .env basado en .env.example
npm.cmd ci
npm.cmd run db:setup
npm.cmd test
npm.cmd run test:integracion
npm.cmd run test:kafka
npm.cmd run start:dev
```

Verificado: compilación, 4 pruebas de cálculo (combinaciones de montos, tasas y plazos; febrero bisiesto; pagos y sobrepagos), integración HTTP con PostgreSQL real y recuperación de outbox tras 503, integración Kafka con Redpanda real, permisos, propiedad, pago concurrente idempotente, recordatorios, reestructuración e historial, reporte y shape de stats. Seed ejecutado dos veces sin duplicar: 6 vigentes, 4 en mora de 5–60 días, 1 reestructurado y 1 cancelado.

Las pruebas de integración crean esquemas aislados dentro de db_modulo4; no borran eventos ni recalculan la cartera de desarrollo. Los datos de prueba permanecen en esos esquemas. El desembolso de las pruebas proviene de un productor de prueba con el contrato de M3; todavía no se ha probado M3 real.

## Integración pendiente con M3

El evento actual de M3 contiene creditoId, beneficiario, monto, canal, fecha, plazoMeses y tasa, pero no usuario ni banda. M4 acepta opcionalmente `usuario` y `banda`/`segmento` en ese evento. Sin usuario, el plan solo aparece para Cobranza/Admin; no se asocia un nombre visible con una identidad ni se permite pagar a otro solicitante. Sin banda, el segmento queda SIN_DATO. Acordar con Elias/Axl cómo propagar estos datos antes de afirmar que está validado el flujo personal completo.

El código de registros de ejemplo se retiró. Su tabla se conserva en el esquema Prisma para evitar que db:push proponga borrar datos antiguos; ningún endpoint ni seed del dominio la utiliza. No se aplicó DELETE físico sobre datos de negocio.

No se ejecutó el build del frontend por instrucción expresa del usuario. No se realizaron commits, push ni merges.
