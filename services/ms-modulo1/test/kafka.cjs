// Prueba de integración: Redpanda y PostgreSQL reales; M2 se sustituye por un productor de prueba.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { createServer } = require('node:http');
const { spawn } = require('node:child_process');
const { parseEnv } = require('node:util');
const { setTimeout: esperar } = require('node:timers/promises');
const { Kafka, logLevel, Partitioners } = require('kafkajs');
const { PrismaClient } = require('@prisma/client');

async function hasta(comprobar, mensaje) {
  const limite = Date.now() + 90000;
  while (Date.now() < limite) { if (await comprobar()) return; await esperar(250); }
  throw new Error(mensaje);
}

async function main() {
  const env = { ...parseEnv(readFileSync('.env', 'utf8')), ...process.env };
  const kafka = new Kafka({ clientId: 'prueba-m1', brokers: (env.KAFKA_BROKERS ?? 'localhost:9092').split(','), logLevel: logLevel.ERROR });
  const admin = kafka.admin();
  const producer = kafka.producer({ createPartitioner: Partitioners.LegacyPartitioner });
  const observer = kafka.consumer({ groupId: `prueba-observador-${randomUUID()}` });
  const prisma = new PrismaClient({ datasources: { db: { url: env.DATABASE_URL } } });
  const vistos = [];
  let proceso;
  let salida = '';
  try {
    await admin.connect();
    await admin.createTopics({ waitForLeaders: true, topics: ['scoring.score.calculado', 'creditos.solicitud.recibida', 'creditos.credito.aprobado'].map(topic => ({ topic, numPartitions: 1, replicationFactor: 1 })) });
    await producer.connect();
    await observer.connect();
    await observer.subscribe({ topics: ['creditos.solicitud.recibida', 'creditos.credito.aprobado'], fromBeginning: true });
    let unido = false;
    observer.on(observer.events.GROUP_JOIN, () => { unido = true; });
    await observer.run({ eachMessage: async ({ message }) => vistos.push(JSON.parse(message.value.toString())) });
    await hasta(() => unido, 'El observador no se unió al grupo Kafka');
    const reserva = createServer();
    await new Promise(resolve => reserva.listen(0, '127.0.0.1', resolve));
    const port = reserva.address().port;
    await new Promise(resolve => reserva.close(resolve));
    proceso = spawn(process.execPath, ['dist/main.js'], {
      cwd: process.cwd(), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...env, PORT: String(port), EVENTS_MODE: 'kafka', FRAUDE_REQUERIDO: 'false',
        KAFKA_GROUP_ID: `prueba-m1-${randomUUID()}`, EVENT_SUBSCRIBERS: '' },
    });
    proceso.stdout.on('data', d => { salida += d.toString(); });
    proceso.stderr.on('data', d => { salida += d.toString(); });
    const url = `http://127.0.0.1:${port}`;
    await hasta(async () => {
      if (proceso.exitCode !== null) throw new Error('M1 terminó antes de conectar a Kafka');
      try {
        const salud = await (await fetch(url + '/health', { signal: AbortSignal.timeout(2000) })).json();
        return salud.db === 'up' && salud.eventos.kafka === 'up';
      } catch { return false; }
    }, 'M1 no conectó a Kafka y PostgreSQL');
    console.log('OK: M1 conectado a Kafka y PostgreSQL reales');
    const usuario = `prueba-kafka-${randomUUID()}`;
    const r = await fetch(url + '/solicitudes', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-rol': 'SOLICITANTE', 'x-usuario': usuario },
      body: JSON.stringify({ documento: 'DOC-PRUEBA-KAFKA', monto: 500, plazoMeses: 12 }),
    });
    assert.equal(r.status, 201);
    const solicitud = await r.json();
    await hasta(() => vistos.some(e => e.tipo === 'creditos.solicitud.recibida' && e.datos.id === solicitud.id), 'La solicitud no se publicó por Kafka');
    const score = { id: randomUUID(), tipo: 'scoring.score.calculado', origen: 'modulo2', fecha: new Date().toISOString(),
      datos: { solicitudId: solicitud.id, score: 650, banda: 'B', shap: [], entradas: { servicios: 0.9 }, modeloVersion: 'v1.0', fuenteBuro: 'EN_VIVO', duracionMs: 15 } };
    await producer.send({ topic: score.tipo, messages: [1, 2].map(() => ({ key: solicitud.id, value: JSON.stringify(score) })) });
    await hasta(() => vistos.some(e => e.tipo === 'creditos.credito.aprobado' && e.datos.id === solicitud.id), 'La decisión no se publicó por Kafka');
    await hasta(() => salida.split(`← [kafka] ${score.tipo}`).length >= 3, 'M1 no terminó de procesar el evento duplicado');
    const vista = await prisma.solicitudVista.findUniqueOrThrow({ where: { id: solicitud.id } });
    assert.equal(vista.estado, 'APROBADA_AUTOMATICA');
    assert.equal((await prisma.eventoRecibido.findUniqueOrThrow({ where: { id: score.id } })).canal, 'kafka');
    assert.equal(await prisma.eventoCredito.count({ where: { streamId: solicitud.id } }), 3);
    assert.equal(vistos.filter(e => e.tipo === 'creditos.credito.aprobado' && e.datos.id === solicitud.id).length, 1);
    assert.ok(!JSON.stringify(vistos.filter(e => e.datos.id === solicitud.id)).includes('DOC-PRUEBA-KAFKA'));
    console.log('OK: solicitud → Kafka → score de prueba → M1 → aprobación publicada por Kafka');
    console.log('OK: duplicado consumido sin repetir decisión ni publicación; documento protegido');
  } catch (error) {
    console.error(salida);
    throw error;
  } finally {
    proceso?.kill();
    await Promise.allSettled([producer.disconnect(), observer.disconnect(), admin.disconnect(), prisma.$disconnect()]);
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
