# M1 — Registro y decisión automática

Primer incremento conforme a `contracts/modulo1.md` y ambos `AGENTS.md`.

## Implementado

- `POST /solicitudes`: documento, monto, plazoMeses; clienteNombre, canal y comercioId opcionales (comercioId obligatorio para COMERCIO).
- Roles de creación: SOLICITANTE, COMERCIO y ADMIN, con `x-usuario` obligatorio.
- `GET /solicitudes`: ANALISTA y ADMIN; filtros estado, canal y limit.
- `GET /solicitudes/mias`: SOLICITANTE; consulta limitada al usuario de la cabecera.
- Documento cifrado con AES-256-GCM, IV aleatorio de 12 bytes y etiqueta de autenticación.
- Evento SolicitudRecibida y proyección guardados en la misma transacción; bloqueo por usuario para evitar solicitudes pendientes simultáneas.
- Publicación de creditos.solicitud.recibida mediante el transporte existente, sin documento en texto plano.
- `/stats` consulta SolicitudVista y devuelve las claves del contrato.
- Consumo de `scoring.score.calculado`, con validación de rango, banda y evidencia. Conserva SHAP, entradas y versión en el stream.
- Hasta USD 500 y score >= 650: aprobación automática; score insuficiente: rechazo; monto mayor o fuente SIN_BURO: revisión manual.
- Consumo de `fraude.verificacion.completada` durante la evaluación: ALTO rechaza; con FRAUDE_REQUERIDO=true se espera el resultado antes de aprobar.
- Consumo idempotente con recibo y efectos de negocio en una misma transacción. Fallos del procesamiento Kafka no confirman el mensaje.
- Hash de datos con claves ordenadas para mantener estabilidad tras persistencia en JSONB. Las firmas Ed25519 siguen pendientes del MVP 4.
- Se deshabilita el controlador de registros de ejemplo. Se conserva su tabla para evitar eliminar datos existentes.

## Configuración y comprobación

Crear `.env` a partir de `.env.example` y generar DATOS_CLAVE_HEX según el comando indicado allí. No versionar la clave ni sustituirla después de almacenar documentos.

Con PostgreSQL disponible y las dependencias instaladas:

```powershell
npm.cmd run prisma:generate
npm.cmd run db:push
npm.cmd run build
npm.cmd test
npm.cmd run test:integracion
npm.cmd run test:kafka
npm.cmd run test:planb
npm.cmd run start:dev
```

Ejemplo de cuerpo para POST /solicitudes, con cabeceras `x-rol: SOLICITANTE` y `x-usuario: maria`:

```json
{ "documento": "12345678", "monto": 400, "plazoMeses": 12 }
```

Comprobar: 201 al crear; 409 al repetir con el mismo usuario pendiente; 403 con rol ANALISTA; 400 con monto no positivo o plazo no entero; `/solicitudes/mias` no devuelve solicitudes de otro usuario ni el documento cifrado.

## Pendiente

- Resolución manual de solicitudes en revisión y sus permisos específicos.
- Detalle, stream de eventos y reconstrucción de proyecciones.
- Consumo de desembolsos, pagos y bonificaciones.
- Firma Ed25519 y endpoints de auditoría (MVP 4). El primer evento tiene hash, pero firma vacía hasta implementar esa etapa.
- Seed del dominio: el seed actual todavía corresponde a Registro; no usarlo como evidencia de solicitudes.
- Reintento persistente de publicaciones fallidas: el transporte de la plantilla solo intenta Kafka/HTTP; todavía no garantiza entrega tras una caída de consumidores.

## Verificación realizada

- Dependencias existentes de M1 instaladas con npm ci; cliente Prisma 5.22 generado.
- Compilación del backend correcta y 8 pruebas automatizadas aprobadas.
- Esquema sincronizado con PostgreSQL local de Docker en db_modulo1.
- Arranque mediante npm run start:dev sin errores de compilación; /health devuelve db=up.
- Integración HTTP con PostgreSQL real: roles (403), validación (400), cifrado y descifrado, aislamiento por usuario, creación concurrente (201/409), evento inválido sin confirmación, evento duplicado concurrente, aprobación automática y publicación única a un receptor de prueba.
- Verificación de hashes tras leer JSONB y claves exactas de /stats.
- La integración crea datos identificados por usuarios prueba-m1-<uuid>; no elimina ni modifica eventos existentes.
- Integración Kafka con Redpanda y PostgreSQL reales: publicación de solicitud, recepción de score, aprobación publicada y duplicado sin repetir decisión. M2 se sustituye por un productor de prueba.
- Plan B verificado con una instancia de prueba configurada en modo Kafka y broker inaccesible, sin detener el broker compartido.
- El flujo con el microservicio real de Scoring todavía no se ha verificado.
- Por instrucción del usuario, no se continúa con instalación ni compilación del frontend.

## Kafka en desarrollo

Redpanda implementa la API Kafka del proyecto. La dependencia kafkajs ya estaba acordada e instalada.

Desde la raíz del repositorio:

```powershell
docker compose up -d postgres redpanda
```

En `.env` de este servicio conservar las claves y configurar:

```dotenv
EVENTS_MODE=kafka
KAFKA_BROKERS=localhost:9092
KAFKA_GROUP_ID=grupo-modulo1
KAFKA_TOPICS_CONSUME=scoring.score.calculado,fraude.verificacion.completada,desembolsos.desembolso.completado,desembolsos.desembolso.fallido,cobranza.pago.registrado,educacion.bonificacion.otorgada
EVENT_SUBSCRIBERS=http://localhost:3002,http://localhost:3003,http://localhost:3005,http://localhost:3006
```

Reiniciar M1 con `npm.cmd run start:dev`. En `/health`, `eventos.modo` debe ser `kafka` y `eventos.kafka` debe llegar a `up` al unirse el consumidor a su grupo.

`EventosService` crea los topics ausentes para el broker local de una réplica, conecta productor y consumidor y envía ambos transportes al mismo método `procesar`. El group ID de M1 debe ser distinto al de los otros servicios. Varias instancias de M1 comparten el mismo grupo.

Cada mensaje usa el sobre del contrato: `{ id, tipo, origen, fecha, datos }`; la clave de partición es la solicitud. El tipo debe coincidir con el topic. Los eventos duplicados se detectan por id en PostgreSQL. Se recuperan mensajes históricos cuando aún no hay offset del grupo, manteniendo idempotencia.

Si la conexión falla, las publicaciones intentan el Plan B HTTP y la conexión Kafka vuelve a intentarse a los 10 segundos. Esto no sustituye un outbox persistente: si Kafka y los receptores HTTP están indisponibles simultáneamente, todavía falta garantizar la entrega posterior.

Para reproducir la prueba de Kafka, ejecutar `npm.cmd run test:kafka` dentro de M1. Usa grupos y puerto HTTP propios y deja datos de prueba en db_modulo1 sin borrar eventos.
