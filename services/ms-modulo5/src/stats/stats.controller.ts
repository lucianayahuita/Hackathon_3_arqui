import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { EstadoPosicion } from '@prisma/client';
import { BANDAS, BandaRiesgoTipo, calcularMorosidad, calcularTir, PosicionFinanciera, redondear2 } from '../finanzas/calculos';
import { PrismaService } from '../prisma/prisma.service';

@ApiTags('stats')
@Controller('stats')
export class StatsController {
  constructor(private prisma: PrismaService) {}

  @Get()
  @ApiOperation({ summary: 'Métricas agregadas del Portal de Inversionistas' })
  async stats() {
    const [fondos, posiciones, eventosRecibidos] = await Promise.all([
      this.prisma.fondo.findMany({ where: { activo: true }, orderBy: { id: 'asc' } }),
      this.prisma.posicionCredito.findMany(),
      this.prisma.eventoRecibido.count(),
    ]);

    const total = posiciones.length;
    const activas = posiciones.filter((p) => p.estado !== EstadoPosicion.CANCELADO);
    const estadosOrden: EstadoPosicion[] = ['DESEMBOLSADO', 'EN_MORA', 'CANCELADO', 'APROBADO'];
    const porEstado = estadosOrden.map((estado) => ({
      nombre: estado,
      cantidad: posiciones.filter((p) => p.estado === estado).length,
    }));

    const exposicionPorBanda = BANDAS.map((banda) => ({
      nombre: banda,
      cantidad: posiciones.filter((p) => p.banda === banda).length,
    }));

    const capitalColocado = redondear2(fondos.reduce((acc, f) => acc + f.capitalColocado, 0));
    const morosidad = calcularMorosidad(posiciones.map(aFinanciera));

    const tirsPorFondo = fondos
      .map((f) => calcularTir(posiciones.filter((p) => p.fondoId === f.id).map(aFinanciera)))
      .filter((r) => r.calculable);
    const tirPromedio = tirsPorFondo.length
      ? redondear2(tirsPorFondo.reduce((acc, r) => acc + r.tir, 0) / tirsPorFondo.length)
      : 0;

    return {
      servicio: 'Portal de Inversionistas',
      modulo: 'modulo5',
      total,
      activos: activas.length,
      porEstado,
      montoTotal: capitalColocado,
      eventosRecibidos,
      ultimaActualizacion: new Date().toISOString(),
      tirPromedio,
      moraPct: morosidad.moraPct,
      capitalColocado,
      exposicionPorBanda,
      fondos: fondos.length,
    };
  }
}

function aFinanciera(p: {
  creditoId: string;
  monto: number;
  tasa: number;
  plazoMeses: number;
  banda: string;
  estado: EstadoPosicion;
  saldo: number;
  pagado: number;
  diasMora: number;
}): PosicionFinanciera {
  return {
    creditoId: p.creditoId,
    monto: p.monto,
    tasa: p.tasa,
    plazoMeses: p.plazoMeses,
    banda: p.banda as BandaRiesgoTipo,
    estado: p.estado,
    saldo: p.saldo,
    pagado: p.pagado,
    diasMora: p.diasMora,
  };
}
