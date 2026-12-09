import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service';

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
      this.prisma.solicitudVista.count(),
      this.prisma.solicitudVista.count({ where: { activo: true } }),
      this.prisma.solicitudVista.groupBy({ by: ['estado'], where: { activo: true }, _count: { _all: true } }),
      this.prisma.solicitudVista.aggregate({ where: { activo: true }, _sum: { monto: true } }),
      this.prisma.eventoRecibido.count(),
    ]);
    const [automaticas, decision, aprobadas] = await Promise.all([
      this.prisma.eventoCredito.count({ where: { tipo: 'AprobadaAutomatica' } }),
      this.prisma.solicitudVista.aggregate({ _avg: { tiempoDecisionMs: true } }),
      this.prisma.solicitudVista.aggregate({ where: { estado: { in: ['APROBADA_AUTOMATICA', 'APROBADA_MANUAL', 'DESEMBOLSADA', 'EN_COBRANZA'] } }, _sum: { monto: true } }),
    ]);
    return {
      servicio: 'Servicio de Créditos',
      modulo: 'modulo1',
      total,
      activos,
      porEstado: grupos.map((g) => ({ nombre: g.estado, cantidad: g._count._all })),
      montoTotal: suma._sum.monto ?? 0,
      eventosRecibidos,
      ultimaActualizacion: new Date().toISOString(),
      aprobacionAutomaticaPct: total ? Math.round(automaticas / total * 10000) / 100 : 0,
      tiempoMedioDecisionMs: decision._avg.tiempoDecisionMs ?? 0,
      enRevision: grupos.find(g => g.estado === 'REVISION_MANUAL')?._count._all ?? 0,
      montoAprobado: aprobadas._sum.monto ?? 0,
    };
  }
}
