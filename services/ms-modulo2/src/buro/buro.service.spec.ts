import assert from 'node:assert/strict';
import test from 'node:test';
import { randomBytes } from 'crypto';
import { CifradoService } from '../seguridad/cifrado.service';
import { BuroService } from './buro.service';

function crearServicio(cache: any) {
  const prisma = {
    cacheBuro: {
      findUnique: async () => cache,
      upsert: async () => ({}),
    },
  };
  const cifrado = new CifradoService(randomBytes(32).toString('base64'));
  const servicio = new BuroService(prisma as any, cifrado);
  (servicio as any).cliente = { consultar: async () => { throw new Error('caído'); } };
  return servicio;
}

test('usa caché vigente cuando el buró falla', async () => {
  const servicio = crearServicio({
    expiraEn: new Date(Date.now() + 60_000),
    respuesta: { consultaExitosa: true, referencia: 'CACHE-1' },
  });
  const resultado = await servicio.consultar('DOC-1');
  assert.equal(resultado.fuente, 'CACHE');
  assert.equal(resultado.penalizacion, 0);
});

test('ignora caché vencida y aplica exactamente SIN_BURO -40', async () => {
  const servicio = crearServicio({
    expiraEn: new Date(Date.now() - 1),
    respuesta: { consultaExitosa: true, referencia: 'VENCIDA' },
  });
  const resultado = await servicio.consultar('DOC-1');
  assert.deepEqual(resultado, { fuente: 'SIN_BURO', penalizacion: -40 });
});
