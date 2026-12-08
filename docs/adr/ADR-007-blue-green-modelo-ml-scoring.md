# ADR-007: Despliegue Blue/Green del Modelo ML de Scoring sin Downtime

- **Estado:** Aceptado · **Autor:** Axl (con Laura)
- **Atributos:** Disponibilidad continua, explicabilidad (SHAP), rollback inmediato

## Contexto
El kata exige que el motor de scoring opere como microservicio independiente con actualización del modelo ML sin tiempo de inactividad y explicabilidad SHAP.

## Decisión
Gestionar `ModeloScoring` en `ms-modulo2` mediante dos ranuras (`AZUL` y `VERDE`) con un solo registro `activo = true`. `POST /modelos` despliega en la ranura inactiva, `POST /modelos/activar` conmuta atómicamente sin reiniciar el servicio y `POST /modelos/rollback` revierte al instante. Cada `DecisionScore` guarda `modeloVersion`, `entradas` y `shap[]`.

## Consecuencias
✅ Cero downtime en cambios de modelo y auditoría exacta por versión. ⚠️ Solo `ADMIN` puede activar o revertir modelos (`@Roles` → 403).

## Evidencia en el prototipo
`contracts/modulo2.md` (`/modelos`, `/modelos/activar`, `/modelos/rollback`, `/sesgo`).
