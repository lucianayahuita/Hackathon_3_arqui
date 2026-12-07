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
      this.prisma.registro.count(),
      this.prisma.registro.count({ where: { activo: true } }),
      this.prisma.registro.groupBy({ by: ['estado'], where: { activo: true }, _count: { _all: true } }),
      this.prisma.registro.aggregate({ where: { activo: true }, _sum: { monto: true } }),
      this.prisma.eventoRecibido.count(),
    ]);
    return {
      servicio: process.env.SERVICE_NAME,
      modulo: process.env.MODULE_KEY,
      total,
      activos,
      porEstado: grupos.map((g) => ({ nombre: g.estado, cantidad: g._count._all })),
      montoTotal: suma._sum.monto ?? 0,
      eventosRecibidos,
      ultimaActualizacion: new Date().toISOString(),
    };
  }
}
