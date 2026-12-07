import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const PREFIJO = (process.env.MODULE_KEY ?? 'tpl').toUpperCase().replace('MODULO', 'M');

const nombres = [
  'Solicitud Norte', 'Solicitud Centro', 'Pedido Urgente', 'Caso Regional', 'Orden Semanal',
  'Revisión Trimestral', 'Alta de Cliente', 'Despacho Sur', 'Inspección Planta', 'Reclamo Prioritario',
  'Reposición Stock', 'Evaluación Anual',
];
const estados = ['PENDIENTE', 'EN_PROCESO', 'COMPLETADO', 'COMPLETADO', 'RECHAZADO'];

async function main() {
  await prisma.registro.deleteMany();
  for (let i = 0; i < nombres.length; i++) {
    await prisma.registro.create({
      data: {
        codigo: `${PREFIJO}-${String(i + 1).padStart(4, '0')}`,
        nombre: nombres[i],
        estado: estados[i % estados.length],
        monto: Math.round((150 + i * 87.5) * 100) / 100,
        activo: i !== nombres.length - 1,
      },
    });
  }
  console.log(`Seed OK: ${nombres.length} registros (${PREFIJO})`);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
