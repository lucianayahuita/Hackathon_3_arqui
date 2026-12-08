import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service';
import { BuroService } from '../buro/buro.service';

@ApiTags('stats')
@Controller('stats')
export class StatsController {
  constructor(private prisma: PrismaService, private buro: BuroService) {}

  @Get()
  @ApiOperation({ summary: 'Métricas agregadas del Motor de Scoring' })
  async stats() {
    const [total, grupos, promedio, duracion, eventosRecibidos, modelo] = await Promise.all([
      this.prisma.decisionScore.count(),
      this.prisma.decisionScore.groupBy({ by: ['banda'], _count: { _all: true } }),
      this.prisma.decisionScore.aggregate({ _avg: { score: true } }),
      this.prisma.decisionScore.aggregate({ _avg: { duracionMs: true } }),
      this.prisma.eventoRecibido.count(),
      this.prisma.modeloScoring.findFirst({ where: { activo: true } }),
    ]);
    const porBanda = grupos.map((g) => ({ nombre: g.banda, cantidad: g._count._all }));
    const estadoBuro = this.buro.estado();
    return {
      servicio: 'Motor de Scoring', modulo: 'modulo2', total, activos: total, porEstado: porBanda,
      montoTotal: 0, eventosRecibidos, ultimaActualizacion: new Date().toISOString(),
      scorePromedio: Math.round(promedio._avg.score ?? 0), porBanda, modeloActivo: modelo?.version ?? null,
      estadoBuro: estadoBuro.estado, cacheHitPct: estadoBuro.cacheHitPct, duracionMediaMs: Math.round(duracion._avg.duracionMs ?? 0),
    };
  }
}
