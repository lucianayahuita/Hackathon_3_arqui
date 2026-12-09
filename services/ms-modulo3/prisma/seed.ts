// Seed del Servicio de Desembolsos: 3 canales + 12 desembolsos históricos.
import { PrismaClient } from '@prisma/client';
import { cifrar } from '../src/comun/cifrado';

const prisma = new PrismaClient();

const canales = [
  { canal: 'BILLETERA', habilitado: true, tasaFalloPct: 10, latenciaMs: 300, comision: 0.5 },
  { canal: 'CUENTA', habilitado: true, tasaFalloPct: 5, latenciaMs: 600, comision: 1.0 },
  { canal: 'CORRESPONSAL', habilitado: true, tasaFalloPct: 8, latenciaMs: 450, comision: 2.0 },
];

const historicos: [string, string, number, string, string, string, number, number, number][] = [
  ['H-1001', 'María Quispe', 450, 'BILLETERA', 'COMPLETADO', '71234567', 6, 18, 540],
  ['H-1002', 'Juan Mamani', 300, 'BILLETERA', 'COMPLETADO', '76543210', 6, 24, 410],
  ['H-1003', 'Rosa Condori', 500, 'CUENTA', 'COMPLETADO', '1000123456789', 12, 18, 820],
  ['H-1004', 'Carlos Choque', 1200, 'CUENTA', 'COMPLETADO', '1000987654321', 18, 24, 760],
  ['H-1005', 'Ana Flores', 250, 'CORRESPONSAL', 'COMPLETADO', 'CI-6543210', 3, 32, 690],
  ['H-1006', 'Luis Vargas', 400, 'BILLETERA', 'COMPLETADO', '70011223', 6, 18, 380],
  ['H-1007', 'Sofía Rojas', 1500, 'CUENTA', 'COMPLETADO', '1000555444333', 24, 24, 910],
  ['H-1008', 'Pedro Huanca', 350, 'BILLETERA', 'COMPLETADO', '72223344', 6, 24, 450],
  ['H-1009', 'Elena Ticona', 200, 'CORRESPONSAL', 'COMPLETADO', 'CI-7788990', 3, 32, 640],
  ['H-1010', 'Miguel Apaza', 3350, 'BILLETERA', 'COMPLETADO', '73334455', 24, 18, 600],
  ['H-1011', 'Lucía Gutiérrez', 500, 'CUENTA', 'FALLIDO', '1000111222333', 12, 24, 0],
  ['H-1012', 'Jorge Limachi', 0, 'BILLETERA', 'EN_PROCESO', '74445566', 6, 18, 0],
];

async function main() {
  await prisma.intentoDesembolso.deleteMany();
  await prisma.desembolso.deleteMany();
  await prisma.canalConfig.deleteMany();
  await prisma.auditoria.deleteMany();
  await prisma.eventoRecibido.deleteMany();

  for (const c of canales) await prisma.canalConfig.create({ data: c });

  const ahora = Date.now();
  for (let i = 0; i < historicos.length; i++) {
    const [creditoId, beneficiario, montoBase, canal, estado, destino, plazoMeses, tasa, dur] = historicos[i];
    const monto = montoBase || 500;
    const creadoEn = new Date(ahora - (historicos.length - i) * 3_600_000);
    const completadoEn = estado === 'COMPLETADO' ? new Date(creadoEn.getTime() + dur) : null;
    const d = await prisma.desembolso.create({
      data: {
        creditoId,
        beneficiario,
        monto,
        canal,
        canalSolicitado: canal,
        destino: cifrar(destino),
        estado,
        plazoMeses,
        tasa,
        creadoEn,
        completadoEn,
        motivoFallo: estado === 'FALLIDO' ? 'Se agotaron los intentos en todos los canales habilitados' : null,
        referenciaProveedor: estado === 'COMPLETADO' ? `${canal.slice(0, 3)}-${(100000 + i * 7919).toString(16).toUpperCase()}` : null,
        codigoRetiro: estado === 'COMPLETADO' && canal === 'CORRESPONSAL' ? String(40000000 + i * 1234567).slice(0, 8) : null,
        codigoExpiraEn: estado === 'COMPLETADO' && canal === 'CORRESPONSAL' ? new Date(creadoEn.getTime() + 72 * 3_600_000) : null,
      },
    });

    const intentos = estado === 'COMPLETADO'
      ? [{ canal, resultado: 'OK', detalle: 'Intento 1/3: acreditado (histórico)', duracionMs: dur }]
      : estado === 'FALLIDO'
        ? ['CUENTA', 'CUENTA', 'CUENTA', 'BILLETERA', 'BILLETERA', 'BILLETERA', 'CORRESPONSAL', 'CORRESPONSAL', 'CORRESPONSAL'].map(
            (c, n) => ({ canal: c, resultado: 'ERROR', detalle: `Intento ${(n % 3) + 1}/3: proveedor no respondió (histórico)`, duracionMs: 300 }),
          )
        : [];

    for (const it of intentos) {
      await prisma.intentoDesembolso.create({ data: { ...it, desembolsoId: d.id, fecha: creadoEn } });
    }
  }

  console.log(`Seed OK: ${canales.length} canales · ${historicos.length} desembolsos históricos`);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
