import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { EventoDto } from '../eventos/evento.dto';
import { planFrances } from './calculos';

export async function crearPlan(tx: Prisma.TransactionClient, evento: EventoDto) {
  if (evento.tipo !== 'desembolsos.desembolso.completado') return;
  const d = evento.datos;
  if (typeof d.creditoId !== 'string' || !d.creditoId.trim()) throw new BadRequestException('El desembolso requiere creditoId');
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`credito:${d.creditoId}`})::bigint)::text`;
  if (await tx.planPago.findUnique({ where: { creditoId: d.creditoId } })) return;
  if (typeof d.monto !== 'number' || typeof d.tasa !== 'number' || typeof d.plazoMeses !== 'number') throw new BadRequestException('El desembolso requiere monto, tasa y plazoMeses numéricos');
  const fecha = new Date(String(d.fecha ?? evento.fecha ?? new Date().toISOString()));
  const cuotas = planFrances(d.monto, d.tasa, d.plazoMeses, fecha);
  const plan = await tx.planPago.create({ data: {
    creditoId: d.creditoId, cliente: String(d.cliente ?? d.beneficiario ?? d.clienteNombre ?? 'Cliente sin identificar'),
    // No se confunde nombre visible con identidad: sin usuario, el acceso personal falla cerrado.
    usuario: typeof d.usuario === 'string' && d.usuario.trim() ? d.usuario : null,
    monto: d.monto, tasa: d.tasa, plazoMeses: d.plazoMeses,
    segmento: ['A', 'B', 'C', 'D'].includes(String(d.segmento ?? d.banda)) ? String(d.segmento ?? d.banda) : 'SIN_DATO',
    creadoEn: fecha, cuotas: { create: cuotas },
  } });
  await tx.auditoria.create({ data: { accion: 'PLAN_GENERADO', entidad: 'PlanPago', entidadId: String(plan.id), detalle: { eventoId: evento.id, origen: evento.origen } } });
}
