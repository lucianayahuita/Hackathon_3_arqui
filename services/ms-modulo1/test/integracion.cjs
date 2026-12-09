// Ejecutar con PostgreSQL disponible y .env local configurado. Solo usa db_modulo1.
const assert = require('node:assert/strict');
const { randomUUID, createDecipheriv } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { createServer } = require('node:http');
const { spawn } = require('node:child_process');
const { parseEnv } = require('node:util');
const { setTimeout: esperar } = require('node:timers/promises');
const { PrismaClient } = require('@prisma/client');
const { hashEvento } = require('../dist/solicitudes/hash-evento');

async function main() {
  const env = { ...parseEnv(readFileSync('.env', 'utf8')), ...process.env };
  const prisma = new PrismaClient({ datasources: { db: { url: env.DATABASE_URL } } });
  const publicados = [];
  const receptor = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    publicados.push(JSON.parse(body));
    res.writeHead(202).end('{}');
  });
  await new Promise(resolve => receptor.listen(0, '127.0.0.1', resolve));
  // Puerto efímero para no interferir con el servicio de desarrollo.
  const reserva = createServer();
  await new Promise(resolve => reserva.listen(0, '127.0.0.1', resolve));
  const port = reserva.address().port;
  await new Promise(resolve => reserva.close(resolve));
  const proceso = spawn(process.execPath, ['dist/main.js'], {
    cwd: process.cwd(), windowsHide: true,
    env: { ...env, PORT: String(port), EVENTS_MODE: process.argv.includes('--sin-broker') ? 'kafka' : 'http',
      ...(process.argv.includes('--sin-broker') ? { KAFKA_BROKERS: '127.0.0.1:1' } : {}), FRAUDE_REQUERIDO: 'false',
      EVENT_SUBSCRIBERS: `http://127.0.0.1:${receptor.address().port}` },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let salida = '';
  proceso.stdout.on('data', d => { salida += d.toString(); });
  proceso.stderr.on('data', d => { salida += d.toString(); });
  const url = `http://127.0.0.1:${port}`;
  async function peticion(ruta, method = 'GET', datos, rol = 'SOLICITANTE', usuario = 'prueba') {
    const r = await fetch(url + ruta, { method, headers: {
      'Content-Type': 'application/json', 'x-rol': rol, 'x-usuario': usuario,
    }, body: datos === undefined ? undefined : JSON.stringify(datos), signal: AbortSignal.timeout(10000) });
    return { status: r.status, body: await r.json() };
  }
  try {
    let listo = false;
    for (let i = 0; i < 180; i++) {
      if (proceso.exitCode !== null) throw new Error('M1 terminó antes de estar disponible');
      try { if ((await peticion('/health')).body.db === 'up') { listo = true; break; } } catch {}
      await esperar(500);
    }
    assert.ok(listo, 'M1 debe arrancar conectado a PostgreSQL');
    console.log('OK: arranque y /health con PostgreSQL real');
    const usuario = `prueba-m1-${randomUUID()}`;
    const dto = { documento: 'DOC-PRUEBA-123', monto: 500, plazoMeses: 12 };
    const alta = await peticion('/solicitudes', 'POST', dto, 'ANALISTA', usuario);
    assert.equal(alta.status, 403);
    assert.equal((await peticion('/solicitudes', 'POST', { ...dto, monto: -1 }, 'SOLICITANTE', usuario)).status, 400);
    const creaciones = await Promise.all([
      peticion('/solicitudes', 'POST', dto, 'SOLICITANTE', usuario),
      peticion('/solicitudes', 'POST', dto, 'SOLICITANTE', usuario),
    ]);
    assert.deepEqual(creaciones.map(r => r.status).sort(), [201, 409]);
    const id = creaciones.find(r => r.status === 201).body.id;
    assert.ok(!('clienteDoc' in creaciones.find(r => r.status === 201).body));
    const vista = await prisma.solicitudVista.findUniqueOrThrow({ where: { id } });
    const [iv, tag, bytes] = vista.clienteDoc.split('.').map(v => Buffer.from(v, 'base64'));
    const descifrador = createDecipheriv('aes-256-gcm', Buffer.from(env.DATOS_CLAVE_HEX, 'hex'), iv);
    descifrador.setAuthTag(tag);
    assert.equal(Buffer.concat([descifrador.update(bytes), descifrador.final()]).toString(), dto.documento);
    assert.equal((await peticion('/solicitudes/mias', 'GET', undefined, 'SOLICITANTE', usuario)).body.length, 1);
    assert.equal((await peticion('/solicitudes/mias', 'GET', undefined, 'SOLICITANTE', usuario + '-otro')).body.length, 0);
    console.log('OK: roles, validación, cifrado, aislamiento y creación concurrente (201/409)');
    const evento = {
      id: randomUUID(), tipo: 'scoring.score.calculado', origen: 'modulo2', fecha: new Date().toISOString(),
      datos: { solicitudId: id, score: 650, banda: 'B', shap: [], entradas: { servicios: 0.9 }, modeloVersion: 'v1.0', fuenteBuro: 'EN_VIVO', duracionMs: 15 },
    };
    assert.equal((await peticion('/eventos', 'POST', { ...evento, datos: { ...evento.datos, score: 900 } })).status, 400);
    assert.equal(await prisma.eventoRecibido.count({ where: { id: evento.id } }), 0, 'un evento fallido no queda confirmado');
    const consumos = await Promise.all([peticion('/eventos', 'POST', evento), peticion('/eventos', 'POST', evento)]);
    assert.ok(consumos.every(r => r.status === 202));
    assert.deepEqual(consumos.map(r => r.body.duplicado).sort(), [false, true]);
    const final = await prisma.solicitudVista.findUniqueOrThrow({ where: { id } });
    assert.equal(final.estado, 'APROBADA_AUTOMATICA');
    assert.equal(final.tasa, 24);
    assert.ok(final.tiempoDecisionMs < 90000);
    const stream = await prisma.eventoCredito.findMany({ where: { streamId: id }, orderBy: { version: 'asc' } });
    assert.deepEqual(stream.map(e => e.tipo), ['SolicitudRecibida', 'ScoreCalculado', 'AprobadaAutomatica']);
    for (const e of stream) assert.equal(e.hash, hashEvento(e.hashPrevio, e.streamId, e.version, e.tipo, e.datos, e.fecha));
    assert.equal(publicados.filter(e => e.tipo === 'creditos.credito.aprobado' && e.datos.id === id).length, 1);
    assert.ok(!JSON.stringify(publicados).includes(dto.documento));
    console.log('OK: aprobación por HTTP, idempotencia concurrente y hashes leídos de JSONB');
    const stats = (await peticion('/stats')).body;
    assert.deepEqual(Object.keys(stats).sort(), ['servicio', 'modulo', 'total', 'activos', 'porEstado', 'montoTotal', 'eventosRecibidos', 'ultimaActualizacion', 'aprobacionAutomaticaPct', 'tiempoMedioDecisionMs', 'enRevision', 'montoAprobado'].sort());
    console.log('OK: /stats cumple las claves del contrato');
  } catch (error) {
    console.error(salida);
    throw error;
  } finally {
    proceso.kill();
    await prisma.$disconnect();
    receptor.closeAllConnections();
    await new Promise(resolve => receptor.close(resolve));
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
