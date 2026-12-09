import { BandaRiesgo, EstadoPosicion, Fondo, Prisma, PrismaClient } from '@prisma/client';
import {
  BandaRiesgoTipo,
  calcularExposicion,
  calcularFlujoProyectado,
  calcularMorosidad,
  calcularTir,
  PosicionFinanciera,
  redondear2,
} from '../src/finanzas/calculos';

const prisma = new PrismaClient();

const FONDOS_SEED = [
  {
    nombre: 'Fondo Andino Inclusión I',
    inversionistaUsuario: 'Inversionista',
    capitalComprometido: 250000,
    limiteExposicionPct: { A: 45, B: 35, C: 15, D: 5 },
  },
  {
    nombre: 'Pacífico Impacto Latam',
    inversionistaUsuario: 'inversionista-2',
    capitalComprometido: 180000,
    limiteExposicionPct: { A: 50, B: 30, C: 15, D: 5 },
  },
  {
    nombre: 'Altiplano Microfinanzas',
    inversionistaUsuario: 'inversionista-3',
    capitalComprometido: 140000,
    limiteExposicionPct: { A: 40, B: 35, C: 18, D: 7 },
  },
  {
    nombre: 'Inversión Digital Sur',
    inversionistaUsuario: 'inversionista-4',
    capitalComprometido: 120000,
    limiteExposicionPct: { A: 45, B: 35, C: 15, D: 5 },
  },
  {
    nombre: 'Capital Inclusivo Norte',
    inversionistaUsuario: 'inversionista-5',
    capitalComprometido: 100000,
    limiteExposicionPct: { A: 50, B: 30, C: 15, D: 5 },
  },
];

const BANDAS_CYCLE: BandaRiesgo[] = [
  'A', 'A', 'B', 'A', 'B', 'C',
  'A', 'B', 'A', 'B', 'C', 'D',
  'A', 'B', 'A', 'B', 'C', 'A',
  'B', 'A', 'B', 'C', 'D', 'A',
  'B', 'A', 'B', 'C', 'A', 'B',
];

const ESTADOS_CYCLE: EstadoPosicion[] = [
  'DESEMBOLSADO', 'DESEMBOLSADO', 'DESEMBOLSADO', 'EN_MORA', 'CANCELADO',
  'DESEMBOLSADO', 'DESEMBOLSADO', 'EN_MORA', 'DESEMBOLSADO', 'APROBADO',
  'DESEMBOLSADO', 'DESEMBOLSADO', 'CANCELADO', 'EN_MORA', 'DESEMBOLSADO',
  'DESEMBOLSADO', 'DESEMBOLSADO', 'DESEMBOLSADO', 'EN_MORA', 'DESEMBOLSADO',
  'CANCELADO', 'DESEMBOLSADO', 'DESEMBOLSADO', 'APROBADO', 'DESEMBOLSADO',
  'DESEMBOLSADO', 'EN_MORA', 'DESEMBOLSADO', 'DESEMBOLSADO', 'DESEMBOLSADO',
];

const TASAS_POR_BANDA: Record<BandaRiesgo, number> = { A: 18, B: 24, C: 32, D: 36 };

async function main() {
  const fondosCreados: Fondo[] = [];
  for (const data of FONDOS_SEED) {
    const fondo = await prisma.fondo.upsert({
      where: { nombre: data.nombre },
      update: {
        inversionistaUsuario: data.inversionistaUsuario,
        capitalComprometido: data.capitalComprometido,
        limiteExposicionPct: data.limiteExposicionPct,
        activo: true,
      },
      create: {
        ...data,
        capitalColocado: 0,
        activo: true,
      },
    });
    fondosCreados.push(fondo);
  }

  for (let i = 0; i < 30; i++) {
    const fondo = fondosCreados[i % fondosCreados.length];
    const banda = BANDAS_CYCLE[i];
    const estado = ESTADOS_CYCLE[i];
    const monto = redondear2(400 + ((i * 175) % 2100));
    const plazoMeses = [4, 6, 9, 12][i % 4];
    const tasa = TASAS_POR_BANDA[banda];
    const pagado = estado === 'CANCELADO'
      ? redondear2(monto * 1.1)
      : estado === 'APROBADO'
        ? 0
        : redondear2(monto * ((i % 3) * 0.15));
    const saldo = estado === 'CANCELADO' ? 0 : Math.max(0, redondear2(monto - pagado));
    const diasMora = estado === 'EN_MORA' ? 7 + (i % 4) * 8 : 0;
    const fechaDesembolso = estado === 'APROBADO' ? null : new Date(Date.now() - (i + 1) * 3 * 86_400_000);

    await prisma.posicionCredito.upsert({
      where: { creditoId: String(101 + i) },
      update: {},
      create: {
        creditoId: String(101 + i),
        fondoId: fondo.id,
        monto,
        tasa,
        plazoMeses,
        banda,
        estado,
        saldo,
        pagado,
        diasMora,
        fechaDesembolso,
      },
    });
  }

  for (const fondo of fondosCreados) {
    const posiciones = await prisma.posicionCredito.findMany({ where: { fondoId: fondo.id } });
    const capitalColocado = redondear2(
      posiciones.filter((p) => p.estado !== EstadoPosicion.CANCELADO).reduce((acc, p) => acc + p.saldo, 0),
    );
    await prisma.fondo.update({ where: { id: fondo.id }, data: { capitalColocado } });

    const snapshotsExistentes = await prisma.metricaSnapshot.count({ where: { fondoId: fondo.id } });
    if (snapshotsExistentes === 0) {
      const mapeadas: PosicionFinanciera[] = posiciones.map((p) => ({
        creditoId: p.creditoId,
        monto: p.monto,
        tasa: p.tasa,
        plazoMeses: p.plazoMeses,
        banda: p.banda as BandaRiesgoTipo,
        estado: p.estado,
        saldo: p.saldo,
        pagado: p.pagado,
        diasMora: p.diasMora,
      }));
      const tir = calcularTir(mapeadas).tir;
      const mora = calcularMorosidad(mapeadas).moraPct;
      const flujo = calcularFlujoProyectado(mapeadas, 12);
      const expo = calcularExposicion(mapeadas).exposicion;

      // Tres puntos históricos para visualizar tendencia desde el primer arranque
      for (let h = 2; h >= 0; h--) {
        await prisma.metricaSnapshot.create({
          data: {
            fondoId: fondo.id,
            tir: redondear2(Math.max(0, tir - h * 0.4)),
            moraPct: redondear2(Math.max(0, mora + h * 0.3)),
            flujoProyectado: flujo as unknown as Prisma.InputJsonValue,
            exposicion: expo as unknown as Prisma.InputJsonValue,
            fecha: new Date(Date.now() - h * 3_600_000),
          },
        });
      }
    }
  }

  console.log(`Seed M5 OK: ${fondosCreados.length} fondos y 30 posiciones históricas`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
