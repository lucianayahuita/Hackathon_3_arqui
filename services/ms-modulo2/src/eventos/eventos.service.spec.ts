import assert from 'node:assert/strict';
import test from 'node:test';
import { EventosService } from './eventos.service';

test('no procesa dos veces un evento con el mismo id', async () => {
  let creado = false;
  let calculos = 0;
  const prisma = {
    eventoRecibido: {
      findUnique: async () => creado ? ({ id: 'evt-1' }) : null,
      create: async () => { creado = true; },
      findMany: async () => [],
    },
  };
  const scoring = {
    calcular: async () => { calculos += 1; return { solicitudId: 'S1', score: 650, banda: 'B', shap: [], entradas: {}, modeloVersion: 'v1.0', fuenteBuro: 'CACHE', duracionMs: 1 }; },
    registrarBono: async () => ({}),
  };
  const servicio = new EventosService(prisma as any, scoring as any);
  const evento = { id: 'evt-1', tipo: 'creditos.solicitud.recibida', origen: 'modulo1', datos: { solicitudId: 'S1', documento: 'D1' } };
  (servicio as any).publicar = async () => ({});
  assert.deepEqual(await servicio.procesar(evento, 'http'), { duplicado: false });
  assert.deepEqual(await servicio.procesar(evento, 'http'), { duplicado: true });
  assert.equal(calculos, 1);
});
