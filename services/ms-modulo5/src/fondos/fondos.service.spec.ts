import test from 'node:test';
import assert from 'node:assert/strict';
import { ForbiddenException } from '@nestjs/common';
import { FondosService } from './fondos.service';
import { PrismaService } from '../prisma/prisma.service';

function crearPrismaMock() {
  const fondos = [
    {
      id: 1,
      nombre: 'Fondo Andino Inclusión I',
      inversionistaUsuario: 'Inversionista',
      capitalComprometido: 100000,
      capitalColocado: 0,
      limiteExposicionPct: { A: 50, B: 30, C: 15, D: 5 },
      activo: true,
    },
    {
      id: 2,
      nombre: 'Pacífico Impacto Latam',
      inversionistaUsuario: 'inversionista-2',
      capitalComprometido: 50000,
      capitalColocado: 0,
      limiteExposicionPct: { A: 50, B: 30, C: 15, D: 5 },
      activo: true,
    },
  ];
  const posiciones: any[] = [];
  const snapshots: any[] = [];

  const db = {
    fondo: {
      findMany: async ({ where, include }: any = {}) => {
        const filtrados = where?.activo !== undefined ? fondos.filter((f) => f.activo === where.activo) : fondos;
        if (!include) return filtrados.map((f) => ({ ...f }));
        return filtrados.map((f) => ({
          ...f,
          posiciones: posiciones
            .filter((p) => p.fondoId === f.id && p.estado !== 'CANCELADO')
            .map((p) => ({ banda: p.banda, saldo: p.saldo })),
        }));
      },
      findUnique: async ({ where }: any) => {
        const f = fondos.find((x) => x.id === where.id);
        return f ? { ...f } : null;
      },
      update: async ({ where, data }: any) => {
        const f = fondos.find((x) => x.id === where.id)!;
        Object.assign(f, data);
        return { ...f };
      },
    },
    posicionCredito: {
      findUnique: async ({ where }: any) => {
        const p = posiciones.find((x) => x.creditoId === where.creditoId);
        return p ? { ...p } : null;
      },
      findMany: async ({ where }: any = {}) =>
        posiciones.filter((p) => (where?.fondoId ? p.fondoId === where.fondoId : true)).map((p) => ({ ...p })),
      create: async ({ data }: any) => {
        const creado = { id: posiciones.length + 1, ...data };
        posiciones.push(creado);
        return { ...creado };
      },
      update: async ({ where, data }: any) => {
        const p = posiciones.find((x) => x.creditoId === where.creditoId)!;
        Object.assign(p, data);
        return { ...p };
      },
    },
    metricaSnapshot: {
      create: async ({ data }: any) => {
        const snap = { id: snapshots.length + 1, fecha: new Date(), ...data };
        snapshots.push(snap);
        return { ...snap };
      },
      findFirst: async ({ where }: any) => snapshots.filter((s) => s.fondoId === where.fondoId).slice(-1)[0] ?? null,
      findMany: async ({ where }: any) => snapshots.filter((s) => s.fondoId === where.fondoId),
    },
    $transaction: async (fn: any) => fn(db),
  };

  return { db: db as unknown as PrismaService, fondos, posiciones, snapshots };
}

test('restringe a INVERSIONISTA a consultar únicamente su propio fondo (403 en otro)', async () => {
  const { db } = crearPrismaMock();
  const service = new FondosService(db);

  const mio = await service.obtenerFondoMio('Inversionista');
  assert.equal(mio.id, 1);

  const autorizado = await service.validarAccesoFondo(1, 'INVERSIONISTA', 'Inversionista');
  assert.equal(autorizado.id, 1);

  await assert.rejects(
    () => service.validarAccesoFondo(2, 'INVERSIONISTA', 'Inversionista'),
    (err: unknown) => err instanceof ForbiddenException && err.message === 'Solo puedes consultar tu propio fondo',
  );

  // ADMIN y SUPERINTENDENCIA pueden consultar cualquier fondo
  assert.equal((await service.validarAccesoFondo(2, 'SUPERINTENDENCIA')).id, 2);
  assert.equal((await service.validarAccesoFondo(2, 'ADMIN')).id, 2);
});

test('asigna crédito, procesa desembolso, mora y pago generando snapshots e idempotencia', async () => {
  const { db, fondos, snapshots } = crearPrismaMock();
  const service = new FondosService(db);

  const pos1 = await service.registrarCreditoAprobado({ creditoId: 'C-500', monto: 1000, banda: 'A', plazoMeses: 6, tasa: 18 });
  assert.equal(pos1?.fondoId, 1); // mayor capital disponible (100k > 50k)
  assert.equal(pos1?.estado, 'APROBADO');
  assert.equal(fondos[0].capitalColocado, 1000);
  assert.equal(snapshots.length, 1);

  // Idempotencia si llega duplicado mismo creditoId
  const dup = await service.registrarCreditoAprobado({ creditoId: 'C-500', monto: 1000, banda: 'A' });
  assert.equal(dup?.creditoId, 'C-500');
  assert.equal(snapshots.length, 1);

  // Desembolso completado -> DESEMBOLSADO + snapshot
  const desembolsado = await service.registrarDesembolsoCompletado({ creditoId: 'C-500', fecha: '2026-12-08T19:00:00.000Z' });
  assert.equal(desembolsado?.estado, 'DESEMBOLSADO');
  assert.equal(snapshots.length, 2);

  // Cuota vencida -> EN_MORA + snapshot
  const enMora = await service.registrarCuotaVencida({ creditoId: 'C-500', diasMora: 12 });
  assert.equal(enMora?.estado, 'EN_MORA');
  assert.equal(enMora?.diasMora, 12);
  assert.equal(snapshots.length, 3);

  // Pago total -> CANCELADO y libera capitalColocado
  const cancelado = await service.registrarPago({ creditoId: 'C-500', monto: 1000 });
  assert.equal(cancelado?.estado, 'CANCELADO');
  assert.equal(cancelado?.saldo, 0);
  assert.equal(fondos[0].capitalColocado, 0);
  assert.equal(snapshots.length, 4);
});
