import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CalcularScoreDto } from './dto/scoring.dto';
import { calcularScore, EntradasScoring, PesosScoring, VARIABLES } from './motor-scoring';
import { BuroService } from '../buro/buro.service';
import { CifradoService } from '../seguridad/cifrado.service';

@Injectable()
export class ScoringService {
  constructor(
    private prisma: PrismaService,
    private buro: BuroService,
    private cifrado: CifradoService,
  ) {}

  async calcular(dto: CalcularScoreDto) {
    const inicio = Date.now();
    const existente = await this.prisma.decisionScore.findUnique({ where: { solicitudId: dto.solicitudId } });
    if (existente) return existente;
    const modelo = await this.prisma.modeloScoring.findFirst({ where: { activo: true } });
    if (!modelo) throw new BadRequestException('No existe un modelo de scoring activo');
    const documentoHash = this.cifrado.hash(dto.documento);
    if (dto.fuentes) {
      await this.prisma.perfilAlternativo.upsert({
        where: { documentoHash },
        create: { documento: this.cifrado.cifrar(dto.documento), documentoHash, ...dto.fuentes },
        update: dto.fuentes,
      });
    }
    const perfil = dto.fuentes ?? await this.prisma.perfilAlternativo.findUnique({ where: { documentoHash } });
    if (!perfil) throw new NotFoundException('No existen fuentes alternativas para el documento');
    const entradas = Object.fromEntries(VARIABLES.map((v) => [v, Number(perfil[v])])) as EntradasScoring;
    const pesos = modelo.pesos as unknown as PesosScoring;
    if (VARIABLES.some((v) => typeof pesos[v] !== 'number')) {
      throw new BadRequestException('El modelo activo contiene pesos inválidos');
    }
    const [bono, resultadoBuro] = await Promise.all([
      this.prisma.bonoEducacion.findUnique({ where: { documentoHash } }),
      this.buro.consultar(dto.documento),
    ]);
    const resultado = calcularScore(entradas, pesos, modelo.intercepto, bono?.puntos ?? 0, resultadoBuro.penalizacion);
    return this.prisma.decisionScore.create({ data: {
      solicitudId: dto.solicitudId,
      documento: this.cifrado.cifrar(dto.documento),
      documentoHash,
      score: resultado.score,
      banda: resultado.banda,
      shap: resultado.shap as unknown as Prisma.InputJsonValue,
      entradas: entradas as unknown as Prisma.InputJsonValue,
      modeloVersion: modelo.version,
      fuenteBuro: resultadoBuro.fuente,
      duracionMs: Date.now() - inicio,
    } });
  }

  listar(limit = 50) {
    return this.prisma.decisionScore.findMany({ orderBy: { fecha: 'desc' }, take: limit });
  }
  async obtener(solicitudId: string) {
    const decision = await this.prisma.decisionScore.findUnique({ where: { solicitudId } });
    if (!decision) throw new NotFoundException('Decisión de score no encontrada');
    return decision;
  }
  async registrarBono(documento: string, puntos: number) {
    const incremento = Math.max(0, Math.min(30, Math.trunc(puntos)));
    const documentoHash = this.cifrado.hash(documento);
    const actual = await this.prisma.bonoEducacion.findUnique({ where: { documentoHash } });
    return this.prisma.bonoEducacion.upsert({
      where: { documentoHash },
      create: { documento: this.cifrado.cifrar(documento), documentoHash, puntos: incremento },
      update: { puntos: Math.min(30, (actual?.puntos ?? 0) + incremento) },
    });
  }
}
