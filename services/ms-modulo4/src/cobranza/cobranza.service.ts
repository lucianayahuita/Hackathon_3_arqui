import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Pago, Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { encolar } from '../eventos/salida';
import { AcuerdoDto, ListarPlanesDto, PagoDto, RecordatorioDto, ReestructurarDto } from './cobranza.dto';
import { centavos, diaUTC, diasEntre, dinero, distribuirPago, planFrances, presentar } from './calculos';

@Injectable()
export class CobranzaService implements OnModuleInit, OnModuleDestroy {
  constructor(private prisma: PrismaService) {}
  private timer?: NodeJS.Timeout;
  private procesando = false;
  private logger = new Logger('Cobranza');
  onModuleInit() {
    if (process.env.RECORDATORIOS_AUTOMATICOS === 'false') return;
    this.timer = setInterval(() => { void this.procesarMora().catch(e => this.logger.error(e.message)); }, 60000);
    this.timer.unref();
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  async listar(q: ListarPlanesDto, usuario?: string) {
    return presentar(await this.prisma.planPago.findMany({
      where: { ...(usuario ? { usuario } : {}), ...(q.estado ? { estado: q.estado } : {}), ...(q.segmento ? { segmento: q.segmento } : {}),
        ...(q.diasMoraMin !== undefined ? { cuotas: { some: { activo: true, diasMora: { gte: q.diasMoraMin } } } } : {}) },
      include: { cuotas: { where: { activo: true }, orderBy: { numero: 'asc' } }, gestiones: { orderBy: { fecha: 'desc' }, take: 20 }, acuerdos: true }, orderBy: { id: 'desc' },
    }));
  }

  async obtener(id: number) {
    const plan = await this.prisma.planPago.findUnique({ where: { id }, include: {
      cuotas: { orderBy: { numero: 'asc' }, include: { pagos: true } }, gestiones: { orderBy: { fecha: 'desc' } }, acuerdos: true,
    } });
    if (!plan) throw new NotFoundException('El plan de pago no existe');
    return presentar(plan);
  }

  private async bloquear(tx: Prisma.TransactionClient, id: number) {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`plan:${id}`})::bigint)::text`;
    const plan = await tx.planPago.findUnique({ where: { id }, include: { cuotas: { where: { activo: true }, orderBy: { numero: 'asc' } } } });
    if (!plan) throw new NotFoundException('El plan de pago no existe');
    return plan;
  }

  async pagar(dto: PagoDto, usuario: string, rol: string) {
    const cuotaInicial = await this.prisma.cuota.findUnique({ where: { id: dto.cuotaId } });
    if (!cuotaInicial) throw new NotFoundException('La cuota no existe');
    return presentar(await this.prisma.$transaction(async tx => {
      const plan = await this.bloquear(tx, cuotaInicial.planId);
      if (rol === 'SOLICITANTE' && plan.usuario !== usuario) throw new ForbiddenException('Solo puedes pagar cuotas de tus propios créditos');
      const cuotas = plan.cuotas.filter(c => c.numero >= cuotaInicial.numero);
      if (!cuotas.some(c => c.id === dto.cuotaId)) throw new BadRequestException('La cuota fue sustituida por una reestructuración');
      const operacionId = dto.referencia ?? randomUUID();
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`pago:${operacionId}`})::bigint)::text`;
      const anteriores = await tx.pago.findMany({ where: { operacionId } });
      if (anteriores.length) {
        if (anteriores.some(p => !cuotas.some(c => c.id === p.cuotaId) || p.canal !== dto.canal) || anteriores.reduce((s, p) => s + centavos(p.monto), 0) !== centavos(dto.monto)) {
          throw new BadRequestException('La referencia ya corresponde a otro pago');
        }
        return { operacionId, pagos: anteriores, duplicado: true };
      }
      if (!cuotaInicial.activo || !plan.activo) throw new BadRequestException('La cuota o el plan ya no están vigentes');
      const aplicaciones = distribuirPago(cuotas, dto.monto);
      const fecha = new Date(Math.max(Date.now(), plan.fechaOperacion?.getTime() ?? 0));
      const pagos: Pago[] = [];
      for (const aplicacion of aplicaciones) {
        await tx.cuota.update({ where: { id: aplicacion.cuotaId }, data: { pagado: aplicacion.pagado } });
        pagos.push(await tx.pago.create({ data: { cuotaId: aplicacion.cuotaId, monto: aplicacion.monto, canal: dto.canal, operacionId, fecha } }));
      }
      await this.recalcular(tx, plan.id, fecha, false);
      const actual = await tx.planPago.findUniqueOrThrow({ where: { id: plan.id } });
      await encolar(tx, 'cobranza.pago.registrado', { creditoId: plan.creditoId, planId: plan.id, monto: dto.monto, operacionId, estado: actual.estado, fecha: fecha.toISOString() });
      await this.auditar(tx, 'PAGO_REGISTRADO', plan.id, { usuario, rol, operacionId, monto: dto.monto });
      return { operacionId, pagos, duplicado: false, estado: actual.estado };
    }));
  }

  async procesarMora(fechaIso?: string) {
    if (this.procesando) return { procesados: 0, enCurso: true };
    this.procesando = true;
    try {
      const fecha = diaUTC(new Date(fechaIso ?? Date.now()));
      if (!Number.isFinite(fecha.getTime())) throw new BadRequestException('Fecha inválida');
      const planes = await this.prisma.planPago.findMany({ where: { activo: true }, select: { id: true } });
      for (const { id } of planes) {
        await this.prisma.$transaction(async tx => {
          const plan = await this.bloquear(tx, id);
          // La simulación de días no se revierte por la tarea automática del reloj real.
          if (plan.fechaOperacion && diaUTC(plan.fechaOperacion) > fecha) return;
          await this.recalcular(tx, id, fecha, true);
        });
      }
      return { procesados: planes.length, fecha: fecha.toISOString() };
    } finally { this.procesando = false; }
  }

  private async recalcular(tx: Prisma.TransactionClient, planId: number, fecha: Date, recordatorios: boolean) {
    const plan = await tx.planPago.findUniqueOrThrow({ where: { id: planId }, include: { cuotas: { where: { activo: true } }, acuerdos: { where: { tipo: 'REESTRUCTURACION' } } } });
    let vencidas = 0;
    let pendientes = 0;
    for (const cuota of plan.cuotas) {
      const saldo = centavos(cuota.total) - centavos(cuota.pagado);
      const dias = saldo > 0 ? Math.max(0, diasEntre(cuota.vence, fecha)) : 0;
      const estado = saldo <= 0 ? 'PAGADA' : dias > 0 ? 'VENCIDA' : 'PENDIENTE';
      if (saldo > 0) pendientes++;
      if (dias > 0) vencidas++;
      await tx.cuota.update({ where: { id: cuota.id }, data: { estado, diasMora: dias } });
      if (estado === 'VENCIDA' && cuota.estado !== 'VENCIDA') {
        await encolar(tx, 'cobranza.cuota.vencida', { creditoId: plan.creditoId, planId, cuotaId: cuota.id, diasMora: dias, monto: dinero(saldo) });
      }
      if (recordatorios && saldo > 0) {
        const faltan = diasEntre(fecha, cuota.vence);
        const canal = faltan === 3 ? 'WHATSAPP' : faltan === 0 ? 'SMS' : dias >= 5 ? 'EMAIL' : null;
        if (canal) {
          const clave = `cuota:${cuota.id}:${canal}`;
          await tx.gestion.upsert({ where: { clave }, update: {}, create: { planId, clave, canal,
            mensaje: `Recordatorio de cuota ${cuota.numero}: saldo USD ${dinero(saldo).toFixed(2)}${dias >= 5 ? '. Requiere llamada de seguimiento del gestor' : ''}`,
            resultado: dias >= 5 ? 'SIMULADO; SEGUIMIENTO_GESTOR_PENDIENTE' : 'SIMULADO', fecha } });
        }
      }
    }
    const estado = pendientes === 0 ? 'CANCELADO' : vencidas ? 'EN_MORA' : plan.acuerdos.length ? 'REESTRUCTURADO' : 'VIGENTE';
    await tx.planPago.update({ where: { id: planId }, data: { estado, activo: pendientes > 0, fechaOperacion: fecha } });
  }

  async recordatorio(id: number, dto: RecordatorioDto, usuario: string) {
    return presentar(await this.prisma.$transaction(async tx => {
      const plan = await this.bloquear(tx, id);
      if (!plan.activo) throw new BadRequestException('El plan está cancelado');
      const gestion = await tx.gestion.create({ data: { planId: id, clave: randomUUID(), canal: dto.canal, mensaje: dto.mensaje ?? 'Recordatorio de pago de su crédito', resultado: 'SIMULADO' } });
      await this.auditar(tx, 'RECORDATORIO_MANUAL', id, { usuario, canal: dto.canal });
      return gestion;
    }));
  }

  async acuerdo(id: number, dto: AcuerdoDto, usuario: string) {
    return presentar(await this.prisma.$transaction(async tx => {
      const plan = await this.bloquear(tx, id);
      if (plan.estado !== 'EN_MORA') throw new BadRequestException('Los acuerdos requieren un crédito en mora');
      if (!dto.detalle?.trim() && dto.monto === undefined) throw new BadRequestException('El acuerdo requiere detalle o monto');
      const saldo = plan.cuotas.reduce((s, c) => s + centavos(c.total) - centavos(c.pagado), 0);
      if (dto.monto !== undefined && centavos(dto.monto) > saldo) throw new BadRequestException('El monto del acuerdo supera la deuda pendiente');
      const acuerdo = await tx.acuerdo.create({ data: { planId: id, tipo: 'ACUERDO_PAGO', detalle: { descripcion: dto.detalle ?? 'Compromiso de pago', ...(dto.monto !== undefined ? { monto: dto.monto } : {}) }, creadoPor: usuario } });
      await this.auditar(tx, 'ACUERDO_REGISTRADO', id, { usuario });
      return acuerdo;
    }));
  }

  async reestructurar(id: number, dto: ReestructurarDto, usuario: string) {
    return presentar(await this.prisma.$transaction(async tx => {
      const plan = await this.bloquear(tx, id);
      if (plan.estado !== 'EN_MORA') throw new BadRequestException('Solo se puede reestructurar un plan EN_MORA');
      if (await tx.acuerdo.findFirst({ where: { planId: id, tipo: 'REESTRUCTURACION' } })) throw new BadRequestException('El crédito ya tiene una reestructuración');
      // Los pagos cubren primero interés y luego capital. No capitalizar intereses futuros.
      const base = plan.cuotas.reduce((s, c) => s + Math.max(0, centavos(c.capital) - Math.max(0, centavos(c.pagado) - centavos(c.interes)))
        + (c.estado === 'VENCIDA' ? Math.max(0, centavos(c.interes) - centavos(c.pagado)) : 0), 0);
      const fecha = new Date(Math.max(Date.now(), plan.fechaOperacion?.getTime() ?? 0));
      const inicio = Math.max(...plan.cuotas.map(c => c.numero)) + 1;
      const nuevas = planFrances(dinero(base), plan.tasa, dto.plazoMeses, fecha, inicio);
      await tx.cuota.updateMany({ where: { planId: id, activo: true }, data: { activo: false } });
      await tx.cuota.createMany({ data: nuevas.map(c => ({ ...c, planId: id })) });
      await tx.acuerdo.create({ data: { planId: id, tipo: 'REESTRUCTURACION', detalle: { descripcion: dto.detalle ?? 'Reestructuración de deuda en mora', saldoReestructurado: dinero(base), plazoAnterior: plan.plazoMeses, plazoMeses: dto.plazoMeses }, creadoPor: usuario, fecha } });
      await tx.planPago.update({ where: { id }, data: { estado: 'REESTRUCTURADO', plazoMeses: dto.plazoMeses, fechaOperacion: fecha } });
      await encolar(tx, 'cobranza.credito.reestructurado', { creditoId: plan.creditoId, planId: id, monto: dinero(base), plazoMeses: dto.plazoMeses, tasa: plan.tasa });
      await this.auditar(tx, 'CREDITO_REESTRUCTURADO', id, { usuario, saldo: dinero(base) });
      return { planId: id, estado: 'REESTRUCTURADO', saldoReestructurado: dinero(base), cuotas: nuevas };
    }));
  }

  async reporte(periodo: string, usuario: string) {
    const planes = await this.prisma.planPago.findMany({ include: { cuotas: { where: { activo: true } } }, orderBy: { id: 'asc' } });
    const registros = planes.map(p => ({ creditoId: p.creditoId, cliente: p.cliente, estado: p.estado, saldo: dinero(p.cuotas.reduce((s, c) => s + centavos(c.total) - centavos(c.pagado), 0)), diasMora: Math.max(0, ...p.cuotas.map(c => c.diasMora)) }));
    return presentar(await this.prisma.$transaction(async tx => {
      const reporte = await tx.reporteBuro.create({ data: { periodo, registros } });
      await this.auditar(tx, 'REPORTE_BURO_GENERADO', reporte.id, { usuario, periodo });
      return reporte;
    }));
  }

  private auditar(tx: Prisma.TransactionClient, accion: string, id: number, detalle: Prisma.InputJsonObject) {
    return tx.auditoria.create({ data: { accion, entidad: 'Cobranza', entidadId: String(id), detalle } });
  }
}
