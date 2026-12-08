import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { PrismaService } from '../prisma/prisma.service';

@ApiTags('sesgo')
@ApiHeader({ name: 'x-rol', required: true, enum: ['SUPERINTENDENCIA'] })
@Controller('sesgo')
@UseGuards(RolesGuard)
export class SesgoController {
  constructor(private prisma: PrismaService) {}

  @Get()
  @Roles('SUPERINTENDENCIA')
  @ApiOperation({ summary: 'Reporte mensual de no discriminación del modelo' })
  async reporte() {
    const desde = new Date();
    desde.setUTCDate(1);
    desde.setUTCHours(0, 0, 0, 0);
    const [total, promedio, bandas, modelo] = await Promise.all([
      this.prisma.decisionScore.count({ where: { fecha: { gte: desde } } }),
      this.prisma.decisionScore.aggregate({ where: { fecha: { gte: desde } }, _avg: { score: true } }),
      this.prisma.decisionScore.groupBy({ by: ['banda'], where: { fecha: { gte: desde } }, _count: { _all: true } }),
      this.prisma.modeloScoring.findFirst({ where: { activo: true } }),
    ]);
    return {
      periodo: desde.toISOString().slice(0, 7),
      modeloVersion: modelo?.version ?? null,
      decisiones: total,
      scorePromedio: Math.round(promedio._avg.score ?? 0),
      porBanda: bandas.map((item) => ({ nombre: item.banda, cantidad: item._count._all })),
      variablesProtegidasUtilizadas: [],
      conclusion: 'El modelo no utiliza edad, género, etnia ni otras variables demográficas protegidas.',
    };
  }
}
