# ADR-005: Circuit Breaker, Caché y Rate Limit para Buró de Crédito (IBM Z SOAP)

- **Estado:** Aceptado · **Autor:** Axl (con Laura)
- **Atributos:** Resiliencia, rendimiento (SLA < 60 s), continuidad operativa

## Contexto
El buró de crédito nacional opera sobre un mainframe IBM Z vía SOAP con límite de 10 consultas/segundo y latencias de 8 a 15 segundos.

## Decisión
Implementar en `ms-modulo2` (sin dependencias externas, clase `CircuitBreaker` en `src/buro/`):
1. **Rate Limit**: token bucket de 10 req/s.
2. **Timeout estricto**: 3 segundos por consulta SOAP.
3. **Circuit Breaker**: 3 fallos seguidos → `ABIERTO` (15 s) → `SEMIABIERTO` (1 prueba) → `CERRADO`.
4. **Caché (`CacheBuro`, 24 h)** y fallback controlado (`SIN_BURO`, −40 pts) registrando `fuenteBuro` (`EN_VIVO` | `CACHE` | `SIN_BURO`) para visibilidad del analista y escalamiento seguro.

## Consecuencias
✅ El pipeline de scoring se mantiene bajo 5 s en operación normal y nunca excede 60 s. ⚠️ Con el buró caído y sin caché, la penalización conservadora evita aprobaciones a ciegas.

## Evidencia en el prototipo
`contracts/modulo2.md`, `services/ms-modulo2` (`GET /buro/estado`, `POST /buro/simulacion`).
