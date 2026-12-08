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
    const [total, porRiesgo, eventosRecibidos, cursosCompletados, usuariosActivos, porNivel] = await Promise.all([
      this.prisma.verificacionFraude.count(),
      this.prisma.verificacionFraude.groupBy({ by: ['riesgo'], _count: { _all: true } }),
      this.prisma.eventoRecibido.count(),
      this.prisma.progresoCurso.count({ where: { completadoEn: { not: null } } }),
      this.prisma.perfilGamificado.count(),
      this.prisma.perfilGamificado.groupBy({ by: ['nivel'], _count: { _all: true } }),
    ]);

    type Grupo = Record<string, unknown> & { _count: { _all: number } };
    const cuenta = (lista: Grupo[], clave: string, valor: string) =>
      lista.find((g) => g[clave] === valor)?._count._all ?? 0;
    const fraudesDetectados = cuenta(porRiesgo as Grupo[], 'riesgo', 'ALTO');

    return {
      servicio: process.env.SERVICE_NAME ?? 'Identidad, Fraude y Educación',
      modulo: process.env.MODULE_KEY ?? 'modulo6',
      total,
      activos: total,
      porEstado: ['BAJO', 'MEDIO', 'ALTO'].map((r) => ({ nombre: r, cantidad: cuenta(porRiesgo as Grupo[], 'riesgo', r) })),
      montoTotal: fraudesDetectados,
      eventosRecibidos,
      ultimaActualizacion: new Date().toISOString(),
      fraudesDetectados,
      tasaFraudePct: total ? Math.round((fraudesDetectados / total) * 1000) / 10 : 0,
      cursosCompletados,
      usuariosActivos,
      porNivel: ['BRONCE', 'PLATA', 'ORO'].map((n) => ({ nombre: n, cantidad: cuenta(porNivel as Grupo[], 'nivel', n) })),
    };
  }
}
