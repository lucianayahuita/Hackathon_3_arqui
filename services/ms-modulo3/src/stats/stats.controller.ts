import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service';

@ApiTags('stats')
@Controller('stats')
export class StatsController {
  constructor(private prisma: PrismaService) {}

  @Get()
  @ApiOperation({ summary: 'Métricas agregadas para el Panel de analítica' })
  async stats() {
    const [total, porEstado, porCanal, suma, sumaOk, eventosRecibidos, completados] = await Promise.all([
      this.prisma.desembolso.count(),
      this.prisma.desembolso.groupBy({ by: ['estado'], _count: { _all: true } }),
      this.prisma.desembolso.groupBy({ by: ['canal'], _count: { _all: true } }),
      this.prisma.desembolso.aggregate({ _sum: { monto: true } }),
      this.prisma.desembolso.aggregate({ where: { estado: 'COMPLETADO' }, _sum: { monto: true } }),
      this.prisma.eventoRecibido.count(),
      this.prisma.desembolso.findMany({
        where: { estado: 'COMPLETADO', completadoEn: { not: null } },
        select: { creadoEn: true, completadoEn: true },
      }),
    ]);

    const nCompletados = completados.length;
    const tiempos = completados.map((d) => d.completadoEn!.getTime() - d.creadoEn.getTime());

    return {
      servicio: process.env.SERVICE_NAME ?? 'Servicio de Desembolsos',
      modulo: process.env.MODULE_KEY ?? 'modulo3',
      total,
      activos: total,
      porEstado: porEstado.map((g) => ({ nombre: g.estado, cantidad: g._count._all })),
      montoTotal: redondear(suma._sum.monto ?? 0),
      eventosRecibidos,
      ultimaActualizacion: new Date().toISOString(),
      porCanal: porCanal.map((g) => ({ nombre: g.canal, cantidad: g._count._all })),
      montoDesembolsado: redondear(sumaOk._sum.monto ?? 0),
      tasaExitoPct: total ? Math.round((nCompletados / total) * 1000) / 10 : 0,
      tiempoMedioMs: tiempos.length ? Math.round(tiempos.reduce((a, b) => a + b, 0) / tiempos.length) : 0,
    };
  }
}

const redondear = (n: number) => Math.round(n * 100) / 100;
