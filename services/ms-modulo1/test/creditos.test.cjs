const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createDecipheriv, randomBytes, randomUUID } = require('node:crypto');
const { ConsumidorCreditosService } = require('../dist/solicitudes/consumidor-creditos.service');
const { hashEvento } = require('../dist/solicitudes/hash-evento');
const { SolicitudesService } = require('../dist/solicitudes/solicitudes.service');

function escenario(monto = 500) {
  let solicitud = {
    id: randomUUID(), monto, score: null, banda: null, riesgoFraude: null,
    estado: 'RECIBIDA', tasa: 0, clienteNombre: 'Cliente de prueba', plazoMeses: 12,
    creadoEn: new Date(),
  };
  const eventos = [];
  const tx = {
    $queryRaw: async () => [],
    solicitudVista: {
      findUnique: async () => solicitud,
      update: async ({ data }) => { solicitud = { ...solicitud, ...data }; return solicitud; },
    },
    eventoCredito: {
      findFirst: async ({ where }) => eventos.filter(e => !where.tipo || e.tipo === where.tipo).at(-1) ?? null,
      create: async ({ data }) => { eventos.push(data); return data; },
    },
  };
  const consumir = new ConsumidorCreditosService();
  const enviar = (tipo, datos) => consumir.manejar(tx, {
    id: randomUUID(), origen: 'modulo2', tipo, datos: { solicitudId: solicitud.id, ...datos },
  });
  return { enviar, eventos, vista: () => solicitud };
}

function score(puntaje, fuenteBuro = 'EN_VIVO') {
  return {
    score: puntaje, banda: puntaje >= 750 ? 'A' : puntaje >= 650 ? 'B' : puntaje >= 550 ? 'C' : 'D',
    shap: [{ variable: 'servicios', valor: 0.9, aporte: 20 }], entradas: { servicios: 0.9 },
    modeloVersion: 'v1.0', fuenteBuro, duracionMs: 15,
  };
}

test('USD 500 y score 650 aprueba, conserva evidencia y encadena la decisión', async () => {
  process.env.FRAUDE_REQUERIDO = 'false';
  const caso = escenario();
  const resultado = await caso.enviar('scoring.score.calculado', score(650));
  assert.equal(caso.vista().estado, 'APROBADA_AUTOMATICA');
  assert.equal(caso.vista().tasa, 24);
  assert.equal(resultado[0].tipo, 'creditos.credito.aprobado');
  assert.deepEqual(caso.eventos[0].datos.shap, score(650).shap);
  assert.ok(caso.vista().tiempoDecisionMs < 90000);
  for (let i = 0; i < caso.eventos.length; i++) {
    const e = caso.eventos[i];
    assert.equal(e.hashPrevio, i ? caso.eventos[i - 1].hash : 'GENESIS');
    assert.equal(e.hash, hashEvento(e.hashPrevio, e.streamId, e.version, e.tipo, e.datos, e.fecha));
  }
  assert.deepEqual(await caso.enviar('scoring.score.calculado', score(750)), []);
  assert.equal(caso.eventos.length, 2, 'un score posterior no vuelve a aprobar');
});

test('score 649 rechaza con motivo', async () => {
  process.env.FRAUDE_REQUERIDO = 'false';
  const caso = escenario();
  const resultado = await caso.enviar('scoring.score.calculado', score(649));
  assert.equal(caso.vista().estado, 'RECHAZADA');
  assert.equal(caso.vista().motivo, 'Score insuficiente');
  assert.equal(resultado[0].tipo, 'creditos.credito.rechazado');
});

test('USD 500.01 y buró sin datos requieren revisión', async () => {
  process.env.FRAUDE_REQUERIDO = 'false';
  for (const [monto, fuente] of [[500.01, 'EN_VIVO'], [100, 'SIN_BURO']]) {
    const caso = escenario(monto);
    const resultado = await caso.enviar('scoring.score.calculado', score(750, fuente));
    assert.equal(caso.vista().estado, 'REVISION_MANUAL');
    assert.equal(resultado[0].tipo, 'creditos.revision.requerida');
  }
});

test('espera fraude obligatorio y decide igual con ambos órdenes de llegada', async () => {
  process.env.FRAUDE_REQUERIDO = 'true';
  for (const primeroScore of [true, false]) {
    const caso = escenario(100);
    const pasos = [
      ['scoring.score.calculado', score(750)],
      ['fraude.verificacion.completada', { riesgo: 'BAJO' }],
    ];
    if (!primeroScore) pasos.reverse();
    assert.deepEqual(await caso.enviar(...pasos[0]), []);
    assert.equal(caso.vista().estado, 'EN_EVALUACION');
    await caso.enviar(...pasos[1]);
    assert.equal(caso.vista().estado, 'APROBADA_AUTOMATICA');
  }
});

test('fraude ALTO rechaza incluso antes del score y para monto mayor a USD 500', async () => {
  process.env.FRAUDE_REQUERIDO = 'true';
  const caso = escenario(800);
  await caso.enviar('fraude.verificacion.completada', { riesgo: 'ALTO' });
  assert.equal(caso.vista().estado, 'RECHAZADA');
  assert.equal(caso.vista().motivo, 'Riesgo de fraude alto');
});

test('score fuera de rango o banda incoherente no altera la solicitud', async () => {
  const caso = escenario();
  await assert.rejects(caso.enviar('scoring.score.calculado', score(851)), /Score inválido/);
  await assert.rejects(caso.enviar('scoring.score.calculado', { ...score(750), banda: 'D' }), /banda no corresponde/);
  assert.equal(caso.vista().estado, 'RECIBIDA');
  assert.equal(caso.eventos.length, 0);
});

test('el hash tolera reordenamiento de claves JSONB y detecta alteraciones', () => {
  const fecha = new Date('2026-12-08T18:30:00.000Z');
  const calcular = datos => hashEvento('GENESIS', 'solicitud-1', 1, 'ScoreCalculado', datos, fecha);
  assert.equal(calcular({ score: 650, entradas: { b: 2, a: 1 } }), calcular({ entradas: { a: 1, b: 2 }, score: 650 }));
  assert.notEqual(calcular({ score: 650 }), calcular({ score: 649 }));
});

test('registrar cifra el documento y evita exponerlo en la respuesta y publicación', async () => {
  process.env.DATOS_CLAVE_HEX = randomBytes(32).toString('hex');
  const guardados = [];
  const publicaciones = [];
  const tx = {
    $queryRaw: async () => [],
    solicitudVista: { findFirst: async () => null, create: async ({ data }) => data },
    eventoCredito: { create: async ({ data }) => { guardados.push(data); return data; } },
    auditoria: { create: async () => ({}) },
  };
  const servicio = new SolicitudesService({ $transaction: fn => fn(tx) }, {
    publicar: async (tipo, datos) => publicaciones.push({ tipo, datos }),
  });
  const dto = { documento: '12345678', monto: 400, plazoMeses: 12 };
  const resultado = await servicio.crear(dto, 'maria', 'SOLICITANTE');
  assert.equal(resultado.estado, 'RECIBIDA');
  assert.ok(!('clienteDoc' in resultado));
  assert.ok(!JSON.stringify(publicaciones).includes(dto.documento));
  assert.ok(publicaciones[0].datos.documento.startsWith('v1:'));
  const [iv, tag, cifrado] = guardados[0].datos.clienteDoc.split('.').map(v => Buffer.from(v, 'base64'));
  const descifrador = createDecipheriv('aes-256-gcm', Buffer.from(process.env.DATOS_CLAVE_HEX, 'hex'), iv);
  descifrador.setAuthTag(tag);
  assert.equal(Buffer.concat([descifrador.update(cifrado), descifrador.final()]).toString(), dto.documento);
  tx.solicitudVista.findFirst = async () => resultado;
  await assert.rejects(servicio.crear(dto, 'maria', 'SOLICITANTE'), /ya tiene una solicitud/);
  assert.equal(guardados.length, 1);
});
