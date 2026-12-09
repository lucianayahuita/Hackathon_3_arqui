import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service';
import { centavos, dinero } from '../cobranza/calculos';

/**
 * GET /stats — el SHAPE es contrato con el front (lib/types.ts → StatsBase).
 * No renombrar claves sin acordarlo con Axl (lección 1: {nombre, cantidad}).
 */
@ApiTags('stats')
@Controller('stats')
export class StatsController {
  constructor(private prisma: PrismaService) {}

  @Get()
  @ApiOperation({ summary: 'Métricas agregadas para el Panel de analítica' })
  async stats() {
    const [total, activos, grupos, suma, eventosRecibidos] = await Promise.all([
      this.prisma.planPago.count(),
      this.prisma.planPago.count({ where: { activo: true } }),
      this.prisma.planPago.groupBy({ by: ['estado'], _count: { _all: true } }),
      this.prisma.planPago.aggregate({ _sum: { monto: true } }),
      this.prisma.eventoRecibido.count(),
    ]);
    const ahora = new Date();
    const [cuotas, pagos, gestiones] = await Promise.all([
      this.prisma.cuota.findMany({ where: { activo: true } }),
      this.prisma.pago.aggregate({ where: { fecha: { gte: new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth(), 1)), lt: new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth() + 1, 1)) } }, _sum: { monto: true } }),
      this.prisma.gestion.groupBy({ by: ['canal'], _count: { _all: true } }),
    ]);
    const saldo = cuotas.reduce((s, c) => s + centavos(c.total) - centavos(c.pagado), 0);
    const vencido = cuotas.filter(c => c.estado === 'VENCIDA').reduce((s, c) => s + centavos(c.total) - centavos(c.pagado), 0);
    return {
      servicio: 'Servicio de Cobranza',
      modulo: 'modulo4',
      total,
      activos,
      porEstado: grupos.map((g) => ({ nombre: g.estado, cantidad: g._count._all })),
      montoTotal: Number(suma._sum.monto ?? 0),
      eventosRecibidos,
      ultimaActualizacion: new Date().toISOString(),
      moraPct: saldo ? Math.round(vencido / saldo * 10000) / 100 : 0,
      montoVencido: dinero(vencido),
      recuperadoMes: Number(pagos._sum.monto ?? 0),
      gestionesPorCanal: gestiones.map(g => ({ nombre: g.canal, cantidad: g._count._all })),
    };
  }
}
