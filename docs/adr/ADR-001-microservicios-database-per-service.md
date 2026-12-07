# ADR-001: Microservicios con una base de datos por servicio

- **Estado:** Propuesto (borrador del esqueleto) · **Autor:** Axl
- **Atributos:** Mantenibilidad, escalabilidad independiente, aislamiento de fallos

## Contexto
El kata exige microservicios y una BD por servicio; 3 devs back trabajan en paralelo.

## Decisión
6 servicios NestJS, cada uno con su BD `db_moduloN` en Postgres. Ningún servicio lee la BD de otro.

## Consecuencias
✅ Despliegue y fallos aislados, trabajo en paralelo sin conflictos. ⚠️ Consistencia eventual y datos duplicados (mitigado con eventos e idempotencia).

## Evidencia en el prototipo
`docker/init.sql`, `services/ms-moduloN/prisma/schema.prisma`.
