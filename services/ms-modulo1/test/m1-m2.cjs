// Requiere M1/M2 ejecutándose, sus BD listas y Kafka activo.
// Crea perfiles sintéticos por HTTP; no accede a la BD de M2 ni sustituye su motor.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { setTimeout: esperar } = require('node:timers/promises');
const m1 = process.env.M1_URL ?? 'http://localhost:3001';
const m2 = process.env.M2_URL ?? 'http://localhost:3002';

async function pedir(base, ruta, method = 'GET', datos, rol = 'ADMIN', usuario = 'prueba-integracion') {
  const r = await fetch(base + ruta, { method, headers: { 'Content-Type': 'application/json', 'x-rol': rol, 'x-usuario': usuario },
    body: datos === undefined ? undefined : JSON.stringify(datos), signal: AbortSignal.timeout(15000) });
  const body = await r.json();
  assert.ok(r.ok, `${method} ${ruta}: HTTP ${r.status} ${body.message ?? ''}`);
  return body;
}

async function main() {
  for (const base of [m1, m2]) {
    const salud = await pedir(base, '/health');
    assert.equal(salud.db, 'up');
    assert.equal(salud.eventos.kafka, 'up');
  }
  const fuentesBuenas = { pagoServiciosPct: 1, antiguedadTelefoniaMeses: 120, recargasMes: 15, transaccionesBilletera: 100, comprasEcommerce: 50, devolucionesEcommerce: 0 };
  const fuentesMalas = { pagoServiciosPct: 0.1, antiguedadTelefoniaMeses: 0, recargasMes: 0, transaccionesBilletera: 0, comprasEcommerce: 0, devolucionesEcommerce: 10 };
  // El simulador recién iniciado usa 8000 ms. Reducimos solo su latencia para
  // verificar EN_VIVO/CACHE y restauramos el valor predeterminado al terminar.
  await pedir(m2, '/buro/simulacion', 'POST', { caido: false, latenciaMs: 50 });
  try {
    for (const [monto, fuentes, esperado] of [
      [500, fuentesBuenas, 'APROBADA_AUTOMATICA'],
      [400, fuentesMalas, 'RECHAZADA'],
      [800, fuentesBuenas, 'REVISION_MANUAL'],
    ]) {
      const sufijo = randomUUID();
      const documento = `DOC-E2E-${sufijo}`;
      const usuario = `prueba-e2e-${sufijo}`;
      // Crear fuentes por API es necesario: M2 no inventa un perfil inexistente.
      await pedir(m2, '/scores', 'POST', { solicitudId: `perfil-${sufijo}`, documento, fuentes });
      const solicitud = await pedir(m1, '/solicitudes', 'POST', { documento, monto, plazoMeses: 12 }, 'SOLICITANTE', usuario);
      let vista;
      const limite = Date.now() + 60000;
      while (Date.now() < limite) {
        const mias = await pedir(m1, '/solicitudes/mias', 'GET', undefined, 'SOLICITANTE', usuario);
        vista = mias.find(s => s.id === solicitud.id);
        if (vista && !['RECIBIDA', 'EN_EVALUACION'].includes(vista.estado)) break;
        await esperar(300);
      }
      assert.equal(vista?.estado, esperado);
      const decision = await pedir(m2, `/scores/${solicitud.id}`, 'GET', undefined, 'ANALISTA');
      assert.equal(vista.score, decision.score);
      assert.equal(vista.banda, decision.banda);
      assert.ok(vista.tiempoDecisionMs < 90000);
      const recibidosM2 = await pedir(m2, '/eventos');
      const eventoSolicitud = recibidosM2.find(e => e.tipo === 'creditos.solicitud.recibida' && e.datos.solicitudId === solicitud.id);
      assert.ok(eventoSolicitud, 'M2 recibió la solicitud real');
      assert.equal(eventoSolicitud.canal, 'kafka');
      assert.ok(eventoSolicitud.datos.documento.startsWith('v1:'));
      assert.ok(!JSON.stringify(eventoSolicitud).includes(documento));
      const recibidosM1 = await pedir(m1, '/eventos');
      const eventoScore = recibidosM1.find(e => e.tipo === 'scoring.score.calculado' && e.datos.solicitudId === solicitud.id);
      assert.equal(eventoScore?.canal, 'kafka');
      assert.equal(eventoScore.origen, 'modulo2');
      assert.ok(Array.isArray(eventoScore.datos.shap));
      console.log(`OK M1 → Kafka → M2 real → Kafka → M1: ${esperado}, score ${vista.score}, banda ${vista.banda}, ${vista.tiempoDecisionMs} ms`);
    }
  } finally {
    await pedir(m2, '/buro/simulacion', 'POST', { caido: false, latenciaMs: 8000 });
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
