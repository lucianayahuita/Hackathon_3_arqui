# ADR-010: Autorización por Rol en Backend (`x-rol` / `@Roles`) con Ingreso Simulado

- **Estado:** Aceptado · **Autor:** Axl (con Luciana)
- **Atributos:** Seguridad de acceso, velocidad de entrega en hackathon, separación de responsabilidades

## Contexto
NeoLend maneja 7 roles (`SOLICITANTE`, `ANALISTA`, `COBRANZA`, `INVERSIONISTA`, `SUPERINTENDENCIA`, `COMERCIO`, `ADMIN`). Implementar un servidor OAuth2/JWT completo excede el tiempo de la hackathon, pero la autorización por rol sí es parte esencial de las reglas de negocio.

## Decisión
Mantener el ingreso por rol simulado en el frontend (`apps/web/lib/rol.ts`), inyectar automáticamente las cabeceras `x-rol` y `x-usuario` desde `apps/web/lib/api.ts`, y validar permisos en cada microservicio NestJS mediante guard `@Roles(...)` devolviendo `403 Forbidden` cuando el rol no corresponde. En producción este mecanismo se reemplaza por validación JWT en el API Gateway sin cambiar los guards de negocio.

## Consecuencias
✅ Permite probar los 7 roles en segundos durante la demo manteniendo reglas de autorización reales en backend. ⚠️ Documentado explícitamente como límite del prototipo frente a JWT productivo.

## Evidencia en el prototipo
`apps/web/lib/api.ts`, `contracts/modulo1..6.md`.
