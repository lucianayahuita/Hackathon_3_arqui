# ADR-003: API Gateway en Next.js (rewrites)

- **Estado:** Propuesto (borrador del esqueleto) · **Autor:** Axl
- **Atributos:** Seguridad (un solo origen), simplicidad, mantenibilidad

## Contexto
El navegador no debe conocer los puertos de 6 servicios ni sufrir CORS.

## Decisión
Next.js reescribe `/api/mN/*` → servicio N. En producción se reemplaza por un gateway gestionado.

## Consecuencias
✅ Cero dependencias extra, un único origen. ⚠️ Sin rate limiting ni auth centralizada (fuera de alcance).

## Evidencia en el prototipo
`apps/web/next.config.ts`.
