import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { BandaRiesgo, EstadoPosicion, Prisma } from '@prisma/client';
import {
  BANDAS,
  bandaPorScore,
  BandaRiesgoTipo,
  calcularExposicion,
  calcularFlujoProyectado,
  calcularMorosidad,
  calcularTir,
  FondoCandidato,
  PosicionFinanciera,
  redondear2,
  seleccionarFondoDisponible,
  tasaPorBanda,
} from '../finanzas/calculos';
import { PrismaService } from '../prisma/prisma.service';
import { ActualizarFondoDto, CrearFondoDto, ListarCreditosQuery } from './dto/fondos.dto';

type TxClient = Prisma.TransactionClient | PrismaService;

@Injectable()
export class FondosService {
  private readonly logger = new Logger(FondosService.name);

  constructor(private prisma: PrismaService) {}

  async listarFondos(incluirInactivos = false) {
    return this.prisma.fondo.findMany({
      where: incluirInactivos ? undefined : { activo: true },
      orderBy: { id: 'asc' },
    });
  }

  async crearFondo(dto: CrearFondoDto) {
    const fondo = await this.prisma.fondo.create({
      data: {
        nombre: dto.nombre.trim(),
        inversionistaUsuario: dto.inversionistaUsuario?.trim() || null,
        capitalComprometido: redondear2(dto.capitalComprometido),
        capitalColocado: 0,
        limiteExposicionPct: dto.limiteExposicionPct as unknown as Prisma.InputJsonValue,
        activo: true,
      },
    });
    await this.recalcularYGuardarSnapshot(fondo.id);
    return fondo;
  }

  async actualizarFondo(id: number, dto: ActualizarFondoDto) {
    const actual = await this.prisma.fondo.findUnique({ where: { id } });
    if (!actual) throw new NotFoundException('Fondo no encontrado');
    if (dto.capitalComprometido !== undefined && dto.capitalComprometido < actual.capitalColocado) {
      throw new BadRequestException('El capital comprometido no puede ser menor al capital ya colocado');
    }
    return this.prisma.fondo.update({
      where: { id },
      data: {
        ...(dto.nombre !== undefined ? { nombre: dto.nombre.trim() } : {}),
        ...(dto.inversionistaUsuario !== undefined ? { inversionistaUsuario: dto.inversionistaUsuario.trim() } : {}),
        ...(dto.capitalComprometido !== undefined ? { capitalComprometido: redondear2(dto.capitalComprometido) } : {}),
        ...(dto.limiteExposicionPct !== undefined
          ? { limiteExposicionPct: dto.limiteExposicionPct as unknown as Prisma.InputJsonValue }
          : {}),
        ...(dto.activo !== undefined ? { activo: dto.activo } : {}),
      },
    });
  }

  async obtenerFondoMio(usuario?: string) {
    const fondo = await this.buscarFondoDeUsuario(usuario);
    if (!fondo) {
      throw new NotFoundException('No existe un fondo asignado para este inversionista');
    }
    const snapshot = await this.prisma.metricaSnapshot.findFirst({
      where: { fondoId: fondo.id },
      orderBy: { fecha: 'desc' },
    });
    return {
      ...fondo,
      capitalDisponible: redondear2(fondo.capitalComprometido - fondo.capitalColocado),
      ultimoSnapshot: snapshot,
    };
  }

  async obtenerMetricas(fondoId: number, rol?: string, usuario?: string) {
    const fondo = await this.validarAccesoFondo(fondoId, rol, usuario);
    const [posiciones, ultimoSnapshot] = await Promise.all([
      this.prisma.posicionCredito.findMany({ where: { fondoId: fondo.id } }),
      this.prisma.metricaSnapshot.findFirst({ where: { fondoId: fondo.id }, orderBy: { fecha: 'desc' } }),
    ]);

    const mapeadas = posiciones.map(aPosicionFinanciera);
    const tirRes = calcularTir(mapeadas);
    const morosidad = calcularMorosidad(mapeadas);
    const exposicion = calcularExposicion(mapeadas);
    const flujoProyectado = calcularFlujoProyectado(mapeadas);

    return {
      id: ultimoSnapshot?.id ?? 0,
      fondoId: fondo.id,
      fondoNombre: fondo.nombre,
      tir: tirRes.tir,
      tirCalculable: tirRes.calculable,
      metodoTir: tirRes.metodo,
      moraPct: morosidad.moraPct,
      saldoEnMora: morosidad.saldoEnMora,
      saldoTotal: morosidad.saldoTotal,
      morosidadPorSegmento: morosidad.porSegmento,
      flujoProyectado,
      exposicion: exposicion.exposicion,
      exposicionDetalle: exposicion.detalle,
      capitalComprometido: fondo.capitalComprometido,
      capitalColocado: fondo.capitalColocado,
      capitalDisponible: redondear2(fondo.capitalComprometido - fondo.capitalColocado),
      fecha: (ultimoSnapshot?.fecha ?? new Date()).toISOString(),
    };
  }

  async obtenerFlujo(fondoId: number, rol?: string, usuario?: string) {
    const fondo = await this.validarAccesoFondo(fondoId, rol, usuario);
    const posiciones = await this.prisma.posicionCredito.findMany({ where: { fondoId: fondo.id } });
    const flujoProyectado = calcularFlujoProyectado(posiciones.map(aPosicionFinanciera), 12);
    return {
      fondoId: fondo.id,
      fondoNombre: fondo.nombre,
      horizonteMeses: 12,
      flujoProyectado,
      fecha: new Date().toISOString(),
    };
  }

  async listarCreditos(fondoId: number, query: ListarCreditosQuery, rol?: string, usuario?: string) {
    const fondo = await this.validarAccesoFondo(fondoId, rol, usuario);
    return this.prisma.posicionCredito.findMany({
      where: {
        fondoId: fondo.id,
        ...(query.banda ? { banda: query.banda as BandaRiesgo } : {}),
        ...(query.estado ? { estado: query.estado as EstadoPosicion } : {}),
      },
      orderBy: { id: 'desc' },
    });
  }

  async obtenerHistorico(fondoId: number, limit = 30, rol?: string, usuario?: string) {
    const fondo = await this.validarAccesoFondo(fondoId, rol, usuario);
    return this.prisma.metricaSnapshot.findMany({
      where: { fondoId: fondo.id },
      orderBy: { fecha: 'asc' },
      take: limit,
    });
  }

  async validarAccesoFondo(fondoId: number, rol?: string, usuario?: string) {
    const fondo = await this.prisma.fondo.findUnique({ where: { id: fondoId } });
    if (!fondo) throw new NotFoundException('Fondo no encontrado');
    if (rol?.toUpperCase() === 'INVERSIONISTA') {
      const propio = await this.buscarFondoDeUsuario(usuario);
      if (!propio || propio.id !== fondo.id) {
        throw new ForbiddenException('Solo puedes consultar tu propio fondo');
      }
    }
    return fondo;
  }

  private async buscarFondoDeUsuario(usuario?: string) {
    const limpio = usuario?.trim();
    if (!limpio) {
      throw new ForbiddenException('Solo puedes consultar tu propio fondo');
    }
    const activos = await this.prisma.fondo.findMany({
      where: { activo: true },
      orderBy: { id: 'asc' },
    });
    const objetivo = limpio.toLowerCase();
    return activos.find(
      (f) =>
        f.inversionistaUsuario?.toLowerCase() === objetivo ||
        f.nombre.toLowerCase() === objetivo ||
        `fondo-${f.id}` === objetivo ||
        String(f.id) === objetivo,
    ) ?? null;
  }

  async registrarCreditoAprobado(datos: Record<string, unknown>) {
    const creditoId = extraerCreditoId(datos);
    if (!creditoId) {
      this.logger.warn('Evento creditos.credito.aprobado sin creditoId');
      return null;
    }

    return this.prisma.$transaction(async (tx) => {
      const existente = await tx.posicionCredito.findUnique({ where: { creditoId } });
      if (existente) return existente;

      const monto = Number(datos.monto ?? 0);
      if (!Number.isFinite(monto) || monto <= 0) {
        throw new BadRequestException('Monto inválido en creditos.credito.aprobado');
      }
      const banda = resolverBanda(datos.banda, datos.score);
      const plazoMeses = Math.max(1, Math.trunc(Number(datos.plazoMeses ?? 6)));
      const tasa = Number.isFinite(Number(datos.tasa)) && Number(datos.tasa) > 0
        ? Number(datos.tasa)
        : tasaPorBanda(banda);

      const fondo = await this.asignarFondoTx(tx, banda, monto);
      const posicion = await tx.posicionCredito.create({
        data: {
          creditoId,
          fondoId: fondo.id,
          monto: redondear2(monto),
          tasa,
          plazoMeses,
          banda: banda as BandaRiesgo,
          estado: EstadoPosicion.APROBADO,
          saldo: redondear2(monto),
          pagado: 0,
          diasMora: 0,
        },
      });
      await this.recalcularYGuardarSnapshot(fondo.id, tx);
      return posicion;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  async registrarDesembolsoCompletado(datos: Record<string, unknown>) {
    const creditoId = extraerCreditoId(datos);
    if (!creditoId) {
      this.logger.warn('Evento desembolsos.desembolso.completado sin creditoId');
      return null;
    }

    return this.prisma.$transaction(async (tx) => {
      const existente = await tx.posicionCredito.findUnique({ where: { creditoId } });
      const fechaDesembolso = datos.fecha ? new Date(String(datos.fecha)) : new Date();

      if (existente) {
        const actualizado = await tx.posicionCredito.update({
          where: { creditoId },
          data: {
            estado: existente.estado === EstadoPosicion.APROBADO ? EstadoPosicion.DESEMBOLSADO : existente.estado,
            fechaDesembolso: existente.fechaDesembolso ?? fechaDesembolso,
          },
        });
        await this.recalcularYGuardarSnapshot(actualizado.fondoId, tx);
        return actualizado;
      }

      const monto = Number(datos.monto ?? 0);
      if (!Number.isFinite(monto) || monto <= 0) {
        this.logger.warn(`Desembolso para crédito ${creditoId} sin posición previa ni monto válido`);
        return null;
      }
      const banda = resolverBanda(datos.banda, datos.score);
      const plazoMeses = Math.max(1, Math.trunc(Number(datos.plazoMeses ?? 6)));
      const tasa = Number.isFinite(Number(datos.tasa)) && Number(datos.tasa) > 0
        ? Number(datos.tasa)
        : tasaPorBanda(banda);
      const fondo = await this.asignarFondoTx(tx, banda, monto);
      const creado = await tx.posicionCredito.create({
        data: {
          creditoId,
          fondoId: fondo.id,
          monto: redondear2(monto),
          tasa,
          plazoMeses,
          banda: banda as BandaRiesgo,
          estado: EstadoPosicion.DESEMBOLSADO,
          saldo: redondear2(monto),
          pagado: 0,
          diasMora: 0,
          fechaDesembolso,
        },
      });
      await this.recalcularYGuardarSnapshot(fondo.id, tx);
      return creado;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  async registrarPago(datos: Record<string, unknown>) {
    const creditoId = extraerCreditoId(datos);
    if (!creditoId) return null;

    return this.prisma.$transaction(async (tx) => {
      const pos = await tx.posicionCredito.findUnique({ where: { creditoId } });
      if (!pos) {
        this.logger.warn(`Pago recibido para crédito inexistente en M5: ${creditoId}`);
        return null;
      }
      const montoPago = Math.max(0, Number(datos.monto ?? datos.montoPago ?? 0));
      const nuevoPagado = redondear2(pos.pagado + montoPago);
      const saldoCalculado = datos.saldoRestante !== undefined
        ? Math.max(0, redondear2(Number(datos.saldoRestante)))
        : Math.max(0, redondear2(pos.saldo - montoPago));
      const cancelado = Boolean(datos.liquidado) || saldoCalculado <= 0.01;
      const nuevoEstado = cancelado
        ? EstadoPosicion.CANCELADO
        : datos.alDia === true && pos.estado === EstadoPosicion.EN_MORA
          ? EstadoPosicion.DESEMBOLSADO
          : pos.estado;

      const actualizado = await tx.posicionCredito.update({
        where: { creditoId },
        data: {
          pagado: nuevoPagado,
          saldo: cancelado ? 0 : saldoCalculado,
          estado: nuevoEstado,
          diasMora: cancelado || datos.alDia === true ? 0 : pos.diasMora,
        },
      });
      await this.recalcularYGuardarSnapshot(pos.fondoId, tx);
      return actualizado;
    });
  }

  async registrarCuotaVencida(datos: Record<string, unknown>) {
    const creditoId = extraerCreditoId(datos);
    if (!creditoId) return null;

    return this.prisma.$transaction(async (tx) => {
      const pos = await tx.posicionCredito.findUnique({ where: { creditoId } });
      if (!pos || pos.estado === EstadoPosicion.CANCELADO) return null;
      const diasMora = Math.max(pos.diasMora, Math.trunc(Number(datos.diasMora ?? 1)));
      const actualizado = await tx.posicionCredito.update({
        where: { creditoId },
        data: { estado: EstadoPosicion.EN_MORA, diasMora },
      });
      await this.recalcularYGuardarSnapshot(pos.fondoId, tx);
      return actualizado;
    });
  }

  async registrarReestructuracion(datos: Record<string, unknown>) {
    const creditoId = extraerCreditoId(datos);
    if (!creditoId) return null;

    return this.prisma.$transaction(async (tx) => {
      const pos = await tx.posicionCredito.findUnique({ where: { creditoId } });
      if (!pos || pos.estado === EstadoPosicion.CANCELADO) return null;
      const plazoMeses = Number(datos.nuevoPlazoMeses ?? datos.plazoMeses ?? pos.plazoMeses);
      const tasa = Number(datos.nuevaTasa ?? datos.tasa ?? pos.tasa);
      const saldo = datos.nuevoSaldo !== undefined ? Math.max(0, Number(datos.nuevoSaldo)) : pos.saldo;

      const actualizado = await tx.posicionCredito.update({
        where: { creditoId },
        data: {
          plazoMeses: Math.max(1, Math.trunc(plazoMeses)),
          tasa: tasa > 0 ? tasa : pos.tasa,
          saldo: redondear2(saldo),
          diasMora: 0,
          estado: EstadoPosicion.DESEMBOLSADO,
        },
      });
      await this.recalcularYGuardarSnapshot(pos.fondoId, tx);
      return actualizado;
    });
  }

  async recalcularYGuardarSnapshot(fondoId: number, tx: TxClient = this.prisma) {
    const posiciones = await tx.posicionCredito.findMany({ where: { fondoId } });
    const mapeadas = posiciones.map(aPosicionFinanciera);
    const capitalColocado = redondear2(
      posiciones
        .filter((p) => p.estado !== EstadoPosicion.CANCELADO)
        .reduce((acc, p) => acc + p.saldo, 0),
    );
    await tx.fondo.update({ where: { id: fondoId }, data: { capitalColocado } });

    const tirRes = calcularTir(mapeadas);
    const morosidad = calcularMorosidad(mapeadas);
    const flujoProyectado = calcularFlujoProyectado(mapeadas, 12);
    const exposicion = calcularExposicion(mapeadas);

    return tx.metricaSnapshot.create({
      data: {
        fondoId,
        tir: tirRes.tir,
        moraPct: morosidad.moraPct,
        flujoProyectado: flujoProyectado as unknown as Prisma.InputJsonValue,
        exposicion: exposicion.exposicion as unknown as Prisma.InputJsonValue,
      },
    });
  }

  private async asignarFondoTx(tx: TxClient, banda: BandaRiesgoTipo, monto: number) {
    const fondos = await tx.fondo.findMany({
      where: { activo: true },
      include: {
        posiciones: {
          where: { estado: { not: EstadoPosicion.CANCELADO } },
          select: { banda: true, saldo: true },
        },
      },
    });

    const candidatos: FondoCandidato[] = fondos.map((f) => {
      const exposicionPorBanda: Record<BandaRiesgoTipo, number> = { A: 0, B: 0, C: 0, D: 0 };
      for (const p of f.posiciones) {
        const b = p.banda as BandaRiesgoTipo;
        if (BANDAS.includes(b)) exposicionPorBanda[b] += p.saldo;
      }
      return {
        id: f.id,
        nombre: f.nombre,
        activo: f.activo,
        capitalComprometido: f.capitalComprometido,
        capitalColocado: f.capitalColocado,
        limiteExposicionPct: (f.limiteExposicionPct ?? {}) as Record<string, number>,
        exposicionPorBanda,
      };
    });

    const elegido = seleccionarFondoDisponible(candidatos, banda, monto);
    if (!elegido) {
      throw new ConflictException(`No existe un fondo con capital disponible y límite de exposición para banda ${banda}`);
    }
    return elegido;
  }
}

function extraerCreditoId(datos: Record<string, unknown>): string {
  const id = datos.creditoId ?? datos.solicitudId ?? datos.id;
  return id !== undefined && id !== null ? String(id).trim() : '';
}

function resolverBanda(bandaRaw: unknown, scoreRaw: unknown): BandaRiesgoTipo {
  const banda = typeof bandaRaw === 'string' ? bandaRaw.trim().toUpperCase() : '';
  if (BANDAS.includes(banda as BandaRiesgoTipo)) return banda as BandaRiesgoTipo;
  return bandaPorScore(scoreRaw !== undefined ? Number(scoreRaw) : undefined);
}

function aPosicionFinanciera(p: {
  creditoId: string;
  monto: number;
  tasa: number;
  plazoMeses: number;
  banda: BandaRiesgo;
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
