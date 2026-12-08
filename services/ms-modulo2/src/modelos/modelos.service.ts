import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, RanuraModelo } from '@prisma/client';
import { EventosService } from '../eventos/eventos.service';
import { PrismaService } from '../prisma/prisma.service';
import { VARIABLES } from '../scoring/motor-scoring';
import { ActivarModeloDto, CrearModeloDto } from './dto/modelos.dto';

@Injectable()
export class ModelosService {
  constructor(private prisma: PrismaService, private eventos: EventosService) {}
  listar() { return this.prisma.modeloScoring.findMany({ orderBy: { creadoEn: 'desc' } }); }

  async crear(dto: CrearModeloDto) {
    this.validarPesos(dto.pesos);
    const activo = await this.prisma.modeloScoring.findFirst({ where: { activo: true } });
    if (!activo) throw new BadRequestException('No existe un modelo activo para determinar la ranura inactiva');
    const ranura = activo.ranura === RanuraModelo.AZUL ? RanuraModelo.VERDE : RanuraModelo.AZUL;
    return this.prisma.modeloScoring.create({
      data: { version: dto.version, ranura, activo: false, pesos: dto.pesos, intercepto: dto.intercepto, umbral: dto.umbral },
    });
  }

  async activar(dto: ActivarModeloDto) {
    const resultado = await this.cambiarActivo(dto.version, 'ACTIVAR');
    await this.eventos.publicar('scoring.modelo.activado', { version: resultado.version, ranura: resultado.ranura });
    return resultado;
  }

  async rollback() {
    const ultima = await this.prisma.modeloActivacion.findFirst({
      where: { anteriorVersion: { not: null } },
      orderBy: { fecha: 'desc' },
    });
    if (!ultima?.anteriorVersion) throw new BadRequestException('No existe una activación anterior para rollback');
    const resultado = await this.cambiarActivo(ultima.anteriorVersion, 'ROLLBACK');
    await this.eventos.publicar('scoring.modelo.activado', { version: resultado.version, ranura: resultado.ranura, rollback: true });
    return resultado;
  }

  private async cambiarActivo(version: string, accion: string) {
    return this.prisma.$transaction(async (tx) => {
      const [actual, objetivo] = await Promise.all([
        tx.modeloScoring.findFirst({ where: { activo: true } }),
        tx.modeloScoring.findUnique({ where: { version } }),
      ]);
      if (!objetivo) throw new NotFoundException('Modelo de scoring no encontrado');
      if (objetivo.activo) throw new BadRequestException('El modelo indicado ya está activo');
      if (!actual) throw new BadRequestException('No existe un modelo activo');
      await tx.modeloScoring.updateMany({ where: { activo: true }, data: { activo: false } });
      const activado = await tx.modeloScoring.update({ where: { version }, data: { activo: true, activadoEn: new Date() } });
      await tx.modeloActivacion.create({ data: { modeloVersion: version, anteriorVersion: actual.version, accion } });
      return activado;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  private validarPesos(pesos: Record<string, number>) {
    const claves = Object.keys(pesos);
    if (claves.length !== VARIABLES.length || VARIABLES.some((variable) => typeof pesos[variable] !== 'number' || !Number.isFinite(pesos[variable]))) {
      throw new BadRequestException(`Los pesos deben contener exactamente: ${VARIABLES.join(', ')}`);
    }
  }
}
