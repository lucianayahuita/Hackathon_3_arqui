import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { EventosService } from '../eventos/eventos.service';
import { PrismaService } from '../prisma/prisma.service';

export const TOPE_BONO_TASA_PP = 3;
export const NIVELES = [{ nivel: 'BRONCE', desde: 0 }, { nivel: 'PLATA', desde: 300 }, { nivel: 'ORO', desde: 700 }];

export function nivelPara(puntos: number) {
  return [...NIVELES].reverse().find((n) => puntos >= n.desde)!.nivel;
}

type Curso = { id: number; titulo: string; modulos: number; puntos: number; bonoScore: number; bonoTasaPct: number; insignia: string; activo: boolean };
type Perfil = { documento: string; puntosTotales: number; nivel: string; insignias: string[]; bonoScoreTotal: number; bonoTasaTotal: number };

@Injectable()
export class EducacionService {
  constructor(private prisma: PrismaService, private eventos: EventosService) {}

  async cursos(documento?: string) {
    const cursos = await this.prisma.curso.findMany({ where: { activo: true }, orderBy: { id: 'asc' } });
    if (!documento) return cursos;
    const progresos = await this.prisma.progresoCurso.findMany({ where: { documento } });
    const mapa = new Map(progresos.map((p) => [p.cursoId, p]));
    return cursos.map((c) => ({ ...c, miProgreso: mapa.get(c.id) ?? null }));
  }

  async avanzar(documento: string, cursoId: number, modulos = 1) {
    const curso = await this.prisma.curso.findUnique({ where: { id: cursoId } }) as Curso | null;
    if (!curso || !curso.activo) throw new NotFoundException(`El curso ${cursoId} no existe o no está activo`);

    const previo = await this.prisma.progresoCurso.findUnique({ where: { documento_cursoId: { documento, cursoId } } });
    if (previo?.completadoEn) throw new ConflictException(`Ya completaste "${curso.titulo}": un curso solo se completa una vez`);

    const hechos = Math.min(curso.modulos, (previo?.modulosCompletados ?? 0) + Math.max(1, modulos));
    const completo = hechos >= curso.modulos;
    const puntos = Math.round((curso.puntos * hechos) / curso.modulos);
    const ganados = puntos - (previo?.puntos ?? 0);

    const progreso = previo
      ? await this.actualizarSiNoCompletado(previo.id, {
          modulosCompletados: hechos,
          avancePct: Math.round((hechos / curso.modulos) * 100),
          puntos,
          completadoEn: completo ? new Date() : null,
        }, curso.titulo)
      : await this.crearProgreso(documento, cursoId, hechos, curso, puntos, completo);

    const perfilPrevio = await this.perfilBase(documento);
    const puntosTotales = perfilPrevio.puntosTotales + ganados;
    const nivel = nivelPara(puntosTotales);
    const insignias = new Set(perfilPrevio.insignias);
    let bonos: { bonoScore: number; bonoTasaPct: number; topeAlcanzado: boolean } | null = null;
    let bonoScoreTotal = perfilPrevio.bonoScoreTotal;
    let bonoTasaTotal = perfilPrevio.bonoTasaTotal;

    if (completo) {
      const completados = await this.prisma.progresoCurso.count({ where: { documento, completadoEn: { not: null } } });
      const activos = await this.prisma.curso.count({ where: { activo: true } });
      if (curso.insignia) insignias.add(curso.insignia);
      if (completados >= 1) insignias.add('Primer curso completado');
      if (completados >= 3) insignias.add('Constancia (3 cursos)');
      if (completados >= activos) insignias.add('Maestro financiero');
      const bonoTasaPct = redondear(Math.max(0, Math.min(curso.bonoTasaPct, TOPE_BONO_TASA_PP - bonoTasaTotal)));
      bonos = { bonoScore: curso.bonoScore, bonoTasaPct, topeAlcanzado: bonoTasaTotal + bonoTasaPct >= TOPE_BONO_TASA_PP };
      bonoScoreTotal += curso.bonoScore;
      bonoTasaTotal = redondear(bonoTasaTotal + bonoTasaPct);
    }
    if (nivel !== perfilPrevio.nivel && nivel !== 'BRONCE') insignias.add(`Nivel ${nivel === 'ORO' ? 'Oro' : 'Plata'}`);

    const perfil = await this.prisma.perfilGamificado.upsert({
      where: { documento },
      update: { puntosTotales, nivel, insignias: [...insignias], bonoScoreTotal, bonoTasaTotal },
      create: { documento, puntosTotales, nivel, insignias: [...insignias], bonoScoreTotal, bonoTasaTotal },
    });
    await this.auditar('PROGRESO', `${documento}:${cursoId}`, { hechos, completo, ganados });

    if (completo && bonos) {
      await this.eventos.publicar('educacion.curso.completado', { id: `${documento}:${cursoId}`, documento, cursoId, curso: curso.titulo, bonoScore: bonos.bonoScore });
      if (bonos.bonoTasaPct > 0) {
        await this.eventos.publicar('educacion.bonificacion.otorgada', { id: `${documento}:${cursoId}`, documento, cursoId, bonoTasaPct: bonos.bonoTasaPct, bonoTasaAcumuladoPct: bonoTasaTotal });
      }
    }

    return {
      progreso,
      perfil,
      completado: completo,
      puntosGanados: ganados,
      bonificaciones: bonos,
      mensaje: completo
        ? `¡Completaste "${curso.titulo}"! +${ganados} puntos, +${bonos!.bonoScore} de score${bonos!.bonoTasaPct > 0 ? ` y -${bonos!.bonoTasaPct} pp en tu tasa` : ' (ya alcanzaste el tope de 3 pp de bono de tasa)'}`
        : `Avance ${progreso!.avancePct}% en "${curso.titulo}" (+${ganados} puntos)`,
    };
  }

  async perfil(documento: string) {
    const p = await this.perfilBase(documento);
    const progresos = await this.prisma.progresoCurso.findMany({
      where: { documento }, include: { curso: { select: { titulo: true, modulos: true } } }, orderBy: { actualizadoEn: 'desc' },
    });
    const siguiente = NIVELES.find((n) => n.desde > p.puntosTotales);
    return { ...p, topeBonoTasaPct: TOPE_BONO_TASA_PP, siguienteNivel: siguiente ? { nivel: siguiente.nivel, faltan: siguiente.desde - p.puntosTotales } : null, cursos: progresos };
  }

  async ranking(limit = 10) {
    const top = await this.prisma.perfilGamificado.findMany({ orderBy: { puntosTotales: 'desc' }, take: limit });
    return top.map((p, i) => ({ posicion: i + 1, documento: p.documento, puntosTotales: p.puntosTotales, nivel: p.nivel, insignias: (p.insignias as string[]).length }));
  }

  private async perfilBase(documento: string): Promise<Perfil> {
    const p = await this.prisma.perfilGamificado.findUnique({ where: { documento } });
    return p ? { ...p, insignias: (p.insignias as string[]) ?? [] } : { documento, puntosTotales: 0, nivel: 'BRONCE', insignias: [], bonoScoreTotal: 0, bonoTasaTotal: 0 };
  }

  private async actualizarSiNoCompletado(id: number, data: Record<string, unknown>, titulo: string) {
    const r = await this.prisma.progresoCurso.updateMany({ where: { id, completadoEn: null }, data });
    if (r.count === 0) throw new ConflictException(`Ya completaste "${titulo}": un curso solo se completa una vez`);
    return this.prisma.progresoCurso.findUnique({ where: { id } });
  }

  private async crearProgreso(documento: string, cursoId: number, hechos: number, curso: Curso, puntos: number, completo: boolean) {
    try {
      return await this.prisma.progresoCurso.create({ data: { documento, cursoId, modulosCompletados: hechos, avancePct: Math.round((hechos / curso.modulos) * 100), puntos, completadoEn: completo ? new Date() : null } });
    } catch (e) {
      if ((e as { code?: string }).code === 'P2002') throw new ConflictException('Tu progreso se está guardando, intenta de nuevo');
      throw e;
    }
  }

  private auditar(accion: string, id: string, detalle?: object) {
    return this.prisma.auditoria.create({ data: { accion, entidad: 'Curso', entidadId: id, detalle } });
  }
}

const redondear = (n: number) => Math.round(n * 100) / 100;
