const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { createServer } = require('node:http');
const { spawn, execFileSync } = require('node:child_process');
const { parseEnv } = require('node:util');
const { setTimeout: esperar } = require('node:timers/promises');
const { PrismaClient } = require('@prisma/client');
const { Kafka, logLevel, Partitioners } = require('kafkajs');
const esKafka = process.argv.includes('--kafka');
async function hasta(fn, mensaje) {
  const limite = Date.now() + 60000;
  while (Date.now() < limite) { if (await fn()) return; await esperar(250); }
  throw new Error(mensaje);
}

async function main() {
  const env = { ...parseEnv(readFileSync('.env', 'utf8')), ...process.env };
  // Aislar el reloj simulado: nunca recalcular la cartera de desarrollo desde las pruebas.
  const conexion = new URL(env.DATABASE_URL);
  conexion.searchParams.set('schema', `prueba_m4_${randomUUID().replaceAll('-', '')}`);
  env.DATABASE_URL = conexion.toString();
  execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'db', 'push', '--skip-generate'], { env, windowsHide: true, timeout: 120000, stdio: 'pipe' });
  const prisma = new PrismaClient({ datasources: { db: { url: env.DATABASE_URL } } });
  const recibidos = [];
  let receptorDisponible = false;
  const receptor = createServer(async (req, res) => {
    let texto = ''; for await (const chunk of req) texto += chunk;
    recibidos.push(JSON.parse(texto));
    res.writeHead(receptorDisponible ? 202 : 503).end('{}');
  });
  await new Promise(resolve => receptor.listen(0, '127.0.0.1', resolve));
  const reserva = createServer();
  await new Promise(resolve => reserva.listen(0, '127.0.0.1', resolve));
  const port = reserva.address().port;
  await new Promise(resolve => reserva.close(resolve));
  let producer, observer, admin;
  if (esKafka) {
    const kafka = new Kafka({ clientId: 'prueba-cobranza', brokers: (env.KAFKA_BROKERS ?? 'localhost:9092').split(','), logLevel: logLevel.ERROR });
    admin = kafka.admin(); await admin.connect();
    const topics = ['desembolsos.desembolso.completado', 'cobranza.pago.registrado', 'cobranza.cuota.vencida', 'cobranza.credito.reestructurado'];
    await admin.createTopics({ waitForLeaders: true, topics: topics.map(topic => ({ topic, numPartitions: 1, replicationFactor: 1 })) });
    producer = kafka.producer({ createPartitioner: Partitioners.LegacyPartitioner }); await producer.connect();
    observer = kafka.consumer({ groupId: `observador-m4-${randomUUID()}` }); await observer.connect();
    await observer.subscribe({ topics: topics.slice(1), fromBeginning: true });
    let unido = false; observer.on(observer.events.GROUP_JOIN, () => { unido = true; });
    await observer.run({ eachMessage: async ({ message }) => { recibidos.push(JSON.parse(message.value.toString())); } });
    await hasta(() => unido, 'El observador Kafka no se conectó');
  }
  const proceso = spawn(process.execPath, ['dist/main.js'], { cwd: process.cwd(), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: {
    ...env, PORT: String(port), EVENTS_MODE: esKafka ? 'kafka' : 'http', RECORDATORIOS_AUTOMATICOS: 'false',
    KAFKA_GROUP_ID: `prueba-m4-${randomUUID()}`, EVENT_SUBSCRIBERS: `http://127.0.0.1:${receptor.address().port}`,
    KAFKA_FROM_BEGINNING: 'false',
  } });
  let salida = ''; proceso.stdout.on('data', d => { salida += d.toString(); }); proceso.stderr.on('data', d => { salida += d.toString(); });
  const url = `http://127.0.0.1:${port}`;
  async function pedir(ruta, method = 'GET', body, rol = 'COBRANZA', usuario = 'gestor-prueba') {
    const r = await fetch(url + ruta, { method, headers: { 'Content-Type': 'application/json', 'x-rol': rol, 'x-usuario': usuario }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(15000) });
    return { status: r.status, body: await r.json() };
  }
  const usuario = `cliente-prueba-${randomUUID()}`;
  async function desembolsar(plazoMeses, fecha = new Date().toISOString()) {
    const creditoId = `credito-prueba-${randomUUID()}`;
    const evento = { id: randomUUID(), origen: 'modulo3', tipo: 'desembolsos.desembolso.completado', fecha,
      datos: { creditoId, monto: 300, tasa: 0, plazoMeses, usuario, beneficiario: 'Cliente sintético', banda: 'A', fecha } };
    if (esKafka) {
      await producer.send({ topic: evento.tipo, messages: [{ key: creditoId, value: JSON.stringify(evento) }] });
      await hasta(async () => !!await prisma.planPago.findUnique({ where: { creditoId } }), 'M4 no consumió el desembolso por Kafka');
      assert.equal((await prisma.eventoRecibido.findUniqueOrThrow({ where: { id: evento.id } })).canal, 'kafka');
    } else assert.equal((await pedir('/eventos', 'POST', evento)).status, 202);
    const repetido = await pedir('/eventos', 'POST', evento);
    assert.equal(repetido.body.duplicado, true);
    await pedir('/eventos', 'POST', { ...evento, id: randomUUID() });
    assert.equal(await prisma.planPago.count({ where: { creditoId } }), 1);
    return prisma.planPago.findUniqueOrThrow({ where: { creditoId }, include: { cuotas: { orderBy: { numero: 'asc' } } } });
  }
  try {
    await hasta(async () => { try { const h = (await pedir('/health')).body; return h.db === 'up' && (!esKafka || h.eventos.kafka === 'up'); } catch { return false; } }, 'M4 no arrancó conectado');
    const plan = await desembolsar(3);
    assert.equal(plan.cuotas.reduce((s, c) => s + Number(c.capital), 0), 300);
    assert.equal((await pedir('/planes', 'GET', undefined, 'SOLICITANTE', usuario)).status, 403);
    assert.ok((await pedir('/planes/mios', 'GET', undefined, 'SOLICITANTE', usuario)).body.some(p => p.id === plan.id));
    assert.equal((await pedir('/planes/mios', 'GET', undefined, 'SOLICITANTE', usuario + '-otro')).body.length, 0);
    assert.equal((await pedir('/pagos', 'POST', { cuotaId: plan.cuotas[0].id, monto: 10, canal: 'BILLETERA' }, 'SOLICITANTE', usuario + '-otro')).status, 403);
    console.log(`OK ${esKafka ? 'Kafka' : 'HTTP'}: plan idempotente, cuotas y permisos por propietario`);
    const vence = plan.cuotas[0].vence;
    for (const delta of [-3, 0, 5]) {
      const fecha = new Date(vence); fecha.setUTCDate(fecha.getUTCDate() + delta);
      assert.equal((await pedir('/mora/procesar', 'POST', { fecha: fecha.toISOString() })).status, 201);
    }
    await pedir('/mora/procesar', 'POST', { fecha: new Date(vence.getTime() + 5 * 86400000).toISOString() });
    const detalle = (await pedir(`/planes/${plan.id}`)).body;
    assert.equal(detalle.estado, 'EN_MORA');
    assert.equal(detalle.cuotas[0].diasMora, 5);
    assert.deepEqual(detalle.gestiones.map(g => g.canal).sort(), ['EMAIL', 'SMS', 'WHATSAPP']);
    const pago = { cuotaId: plan.cuotas[0].id, monto: 120, canal: 'BILLETERA', referencia: randomUUID() };
    const pagos = await Promise.all([pedir('/pagos', 'POST', pago, 'SOLICITANTE', usuario), pedir('/pagos', 'POST', pago, 'SOLICITANTE', usuario)]);
    assert.ok(pagos.every(p => p.status === 201));
    assert.deepEqual(pagos.map(p => p.body.duplicado).sort(), [false, true]);
    const cuotas = await prisma.cuota.findMany({ where: { planId: plan.id }, orderBy: { numero: 'asc' } });
    assert.equal(Number(cuotas[0].pagado), 100); assert.equal(Number(cuotas[1].pagado), 20);
    assert.equal((await pedir('/pagos', 'POST', { ...pago, referencia: randomUUID(), monto: 180.01 })).status, 400);
    const saldo = { ...pago, referencia: randomUUID(), monto: 180 };
    assert.equal((await pedir('/pagos', 'POST', saldo)).body.estado, 'CANCELADO');
    assert.equal((await pedir('/pagos', 'POST', saldo)).body.duplicado, true);
    console.log('OK: calendario de recordatorios, mora, pago concurrente, excedente y cancelación');
    const fechaPasada = new Date(); fechaPasada.setUTCMonth(fechaPasada.getUTCMonth() - 2);
    const mora = await desembolsar(3, fechaPasada.toISOString());
    await pedir('/mora/procesar', 'POST', {});
    assert.equal((await pedir(`/planes/${mora.id}/reestructurar`, 'POST', { plazoMeses: 6 }, 'ADMIN')).status, 403);
    assert.equal((await pedir(`/planes/${mora.id}/acuerdos`, 'POST', { monto: 50 })).status, 201);
    assert.equal((await pedir(`/planes/${mora.id}/reestructurar`, 'POST', { plazoMeses: 6 })).status, 201);
    assert.equal(await prisma.cuota.count({ where: { planId: mora.id, activo: false } }), 3);
    assert.equal(await prisma.cuota.count({ where: { planId: mora.id, activo: true } }), 6);
    const nuevas = await prisma.cuota.findMany({ where: { planId: mora.id, activo: true }, orderBy: { numero: 'asc' } });
    await pedir('/mora/procesar', 'POST', { fecha: new Date(nuevas[0].vence.getTime() + 86400000).toISOString() });
    assert.equal((await pedir(`/planes/${mora.id}/reestructurar`, 'POST', { plazoMeses: 8 })).status, 400);
    assert.equal((await pedir('/reportes/buro', 'POST', {})).status, 201);
    const stats = (await pedir('/stats')).body;
    assert.deepEqual(Object.keys(stats).sort(), ['servicio','modulo','total','activos','porEstado','montoTotal','eventosRecibidos','ultimaActualizacion','moraPct','montoVencido','recuperadoMes','gestionesPorCanal'].sort());
    assert.equal(typeof stats.montoTotal, 'number');
    console.log('OK: acuerdos, reestructuración única, historial, reporte y shape exacto de /stats');
    if (!esKafka) {
      await hasta(() => recibidos.some(e => e.tipo === 'cobranza.pago.registrado' && e.datos.creditoId === plan.creditoId), 'No se intentó publicar');
      assert.ok(await prisma.eventoSalida.count({ where: { publicado: false } }) > 0);
      receptorDisponible = true;
    }
    await hasta(() => recibidos.some(e => e.tipo === 'cobranza.credito.reestructurado' && e.datos.creditoId === mora.creditoId), 'No llegó la reestructuración');
    await hasta(async () => {
      const eventos = await prisma.eventoSalida.findMany({ where: { tipo: 'cobranza.pago.registrado' } });
      return eventos.filter(e => e.datos.creditoId === plan.creditoId).every(e => e.publicado);
    }, 'El outbox no confirmó la publicación');
    const ids = recibidos.filter(e => e.tipo === 'cobranza.pago.registrado' && e.datos.operacionId === pago.referencia).map(e => e.id);
    assert.equal(new Set(ids).size, 1, 'los reintentos conservan el id del sobre');
    console.log(`OK: outbox y publicaciones ${esKafka ? 'Kafka reales' : 'HTTP con recuperación tras 503'}`);
  } catch (e) { console.error(salida); throw e; }
  finally {
    proceso.kill(); receptor.closeAllConnections(); await new Promise(resolve => receptor.close(resolve));
    await Promise.allSettled([prisma.$disconnect(), producer?.disconnect(), observer?.disconnect(), admin?.disconnect()]);
  }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
