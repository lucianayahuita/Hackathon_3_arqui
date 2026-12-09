import test from 'node:test';
import assert from 'node:assert/strict';
import { EventosService } from './eventos.service';
import { FondosService } from '../fondos/fondos.service';
import { PrismaService } from '../prisma/prisma.service';

test('procesa eventos de M1, M3 y M4 de forma idempotente', async () => {
  const recibidos = new Set<string>();
  const llamadas: string[] = [];

  const prisma = {
    eventoRecibido: {
      findUnique: async ({ where }: { where: { id: string } }) => (recibidos.has(where.id) ? { id: where.id } : null),
      create: async ({ data }: { data: { id: string } }) => {
        recibidos.add(data.id);
        return data;
      },
    },
  } as unknown as PrismaService;

  const fondos = {
    registrarCreditoAprobado: async () => llamadas.push('aprobado'),
    registrarDesembolsoCompletado: async () => llamadas.push('desembolsado'),
    registrarPago: async () => llamadas.push('pago'),
    registrarCuotaVencida: async () => llamadas.push('vencida'),
    registrarReestructuracion: async () => llamadas.push('reestructurado'),
  } as unknown as FondosService;

  const service = new EventosService(prisma, fondos);

  const ev1 = { id: 'ev-1', tipo: 'creditos.credito.aprobado', origen: 'modulo1', fecha: '2026-12-08T19:00:00Z', datos: { creditoId: '10' } };
  assert.deepEqual(await service.procesar(ev1, 'http'), { duplicado: false });
  assert.deepEqual(await service.procesar(ev1, 'kafka'), { duplicado: true });

  await service.procesar({ id: 'ev-2', tipo: 'desembolsos.desembolso.completado', origen: 'modulo3', fecha: '2026-12-08T19:01:00Z', datos: {} }, 'http');
  await service.procesar({ id: 'ev-3', tipo: 'cobranza.pago.registrado', origen: 'modulo4', fecha: '2026-12-08T19:02:00Z', datos: {} }, 'http');
  await service.procesar({ id: 'ev-4', tipo: 'cobranza.cuota.vencida', origen: 'modulo4', fecha: '2026-12-08T19:03:00Z', datos: {} }, 'http');
  await service.procesar({ id: 'ev-5', tipo: 'cobranza.credito.reestructurado', origen: 'modulo4', fecha: '2026-12-08T19:04:00Z', datos: {} }, 'http');

  assert.deepEqual(llamadas, ['aprobado', 'desembolsado', 'pago', 'vencida', 'reestructurado']);
});
