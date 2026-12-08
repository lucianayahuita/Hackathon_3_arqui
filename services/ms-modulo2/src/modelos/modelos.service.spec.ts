import assert from 'node:assert/strict';
import test from 'node:test';
import { BadRequestException } from '@nestjs/common';
import { ModelosService } from './modelos.service';

function escenario(anteriorVersion = 'v1.0') {
  const operaciones: string[] = [];
  const tx = {
    modeloScoring: {
      findFirst: async () => ({ version: 'v1.0', activo: true }),
      findUnique: async ({ where }: any) => ({ version: where.version, ranura: 'VERDE', activo: false }),
      updateMany: async () => { operaciones.push('desactivar'); },
      update: async ({ where }: any) => { operaciones.push(`activar:${where.version}`); return { version: where.version, ranura: 'VERDE', activo: true }; },
    },
    modeloActivacion: { create: async () => { operaciones.push('historial'); } },
  };
  const prisma = {
    $transaction: async (fn: any) => fn(tx),
    modeloActivacion: { findFirst: async () => anteriorVersion ? ({ anteriorVersion }) : null },
  };
  const eventos = { publicar: async () => ({}) };
  return { servicio: new ModelosService(prisma as any, eventos as any), operaciones };
}

test('activa un modelo desactivando el anterior dentro de la transacción', async () => {
  const { servicio, operaciones } = escenario();
  await servicio.activar({ version: 'v1.1' });
  assert.deepEqual(operaciones, ['desactivar', 'activar:v1.1', 'historial']);
});

test('rollback restaura la versión registrada como anterior', async () => {
  const { servicio, operaciones } = escenario('v1.0');
  await servicio.rollback();
  assert.ok(operaciones.includes('activar:v1.0'));
});

test('rollback falla claramente cuando no existe historial', async () => {
  const { servicio } = escenario('');
  await assert.rejects(() => servicio.rollback(), BadRequestException);
});
