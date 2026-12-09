import { PrismaClient } from '@prisma/client';
import { crearPlan } from '../src/cobranza/crear-plan';
import { diasEntre, planFrances, sumarMeses } from '../src/cobranza/calculos';

const prisma = new PrismaClient();
async function main() {
  for (let i = 0; i < 12; i++) {
    const creditoId = `DEMO-M4-${String(i + 1).padStart(3, '0')}`;
    await prisma.$transaction(async tx => {
      if (await tx.planPago.findUnique({ where: { creditoId } })) return;
      const ahora = new Date();
      const diasMora = i >= 6 && i <= 9 ? [5, 20, 45, 60][i - 6] : 0;
      const primera = new Date(ahora);
      primera.setUTCDate(primera.getUTCDate() - diasMora);
      const fecha = diasMora ? sumarMeses(primera, -1) : ahora;
      await crearPlan(tx, { id: `seed-${creditoId}`, tipo: 'desembolsos.desembolso.completado', origen: 'seed-modulo4', datos: {
        creditoId, cliente: `Cliente demostración ${i + 1}`, usuario: `solicitante-demo-${i + 1}`,
        monto: 300 + i * 75, tasa: 18, plazoMeses: 12, banda: ['A', 'B', 'C'][i % 3], fecha: fecha.toISOString(),
      } });
      const plan = await tx.planPago.findUniqueOrThrow({ where: { creditoId }, include: { cuotas: true } });
      if (diasMora) {
        for (const cuota of plan.cuotas) {
          const dias = Math.max(0, diasEntre(cuota.vence, ahora));
          if (dias) await tx.cuota.update({ where: { id: cuota.id }, data: { estado: 'VENCIDA', diasMora: dias } });
        }
        await tx.planPago.update({ where: { id: plan.id }, data: { estado: 'EN_MORA', fechaOperacion: ahora } });
        await tx.gestion.create({ data: { planId: plan.id, clave: `seed-gestion-${creditoId}`, canal: 'EMAIL', mensaje: 'Recordatorio de demostración y seguimiento de mora', resultado: 'SIMULADO' } });
      }
      if (i === 10) {
        await tx.cuota.updateMany({ where: { planId: plan.id }, data: { activo: false } });
        await tx.cuota.createMany({ data: planFrances(Number(plan.monto), plan.tasa, 6, ahora, 13).map(c => ({ ...c, planId: plan.id })) });
        await tx.planPago.update({ where: { id: plan.id }, data: { estado: 'REESTRUCTURADO', plazoMeses: 6 } });
        await tx.acuerdo.create({ data: { planId: plan.id, tipo: 'REESTRUCTURACION', detalle: { descripcion: 'Caso sintético reestructurado para demostración' }, creadoPor: 'seed' } });
      }
      if (i === 11) {
        for (const cuota of plan.cuotas) {
          await tx.cuota.update({ where: { id: cuota.id }, data: { pagado: cuota.total, estado: 'PAGADA' } });
          await tx.pago.create({ data: { cuotaId: cuota.id, operacionId: `seed-${creditoId}-${cuota.numero}`, monto: cuota.total, canal: 'BILLETERA' } });
        }
        await tx.planPago.update({ where: { id: plan.id }, data: { estado: 'CANCELADO', activo: false } });
      }
    }, { timeout: 20000 });
  }
  console.log('Seed M4 OK: 12 planes de demostración; sin eliminar ni sobrescribir datos existentes');
}
main().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
