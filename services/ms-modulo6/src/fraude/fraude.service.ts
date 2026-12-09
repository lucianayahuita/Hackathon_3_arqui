import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { DIMENSION, hashDocumento, plantillaDesdeHash, similitudCoseno } from '../comun/biometria';
import { cifrar, descifrar } from '../comun/cifrado';
import { EventosService } from '../eventos/eventos.service';
import { PrismaService } from '../prisma/prisma.service';

export const UMBRAL_ALTO = 0.9; // RN-6.1
export const UMBRAL_PARCIAL = 0.75; // RN-6.2
export const VENTANA_VELOCIDAD_MS = 10 * 60 * 1000; // RN-6.2
export const MAX_SOLICITUDES_VENTANA = 3; // RN-6.2

export type EntradaVerificacion = {
  solicitudId: string;
  documento?: string;
  documentoHash?: string;
  dispositivo?: string;
  biometria?: number[];
};
type Actor = { usuario: string; rol: string };

@Injectable()
export class FraudeService implements OnModuleInit {
  private readonly logger = new Logger('Fraude');

  constructor(private prisma: PrismaService, private eventos: EventosService) {}

  onModuleInit() {
    // Se consume la solicitud recibida en M1 y se verifica en tiempo real.
    this.eventos.registrar('creditos.solicitud.recibida', async (d) => {
      const solicitudId = d.solicitudId ?? d.streamId ?? d.id;
      if (solicitudId === undefined || solicitudId === null) {
        this.logger.warn('creditos.solicitud.recibida sin solicitudId: ignorado');
        return;
      }
      await this.verificar(
        {
          solicitudId: String(solicitudId),
          documento: (d.documento ?? d.clienteDoc ?? d.documentoIdentidad) as string | undefined,
          documentoHash: d.documentoHash as string | undefined,
          dispositivo: (d.dispositivo ?? d.dispositivoId ?? d.deviceId) as string | undefined,
          biometria: Array.isArray(d.biometria) ? (d.biometria as number[]) : undefined,
        },
        { usuario: 'sistema', rol: 'INTERNO' },
      );
    });
  }

  /** RN-6.1 · RN-6.2 · RN-6.3 · RN-6.4 */
  async verificar(e: EntradaVerificacion, actor: Actor) {
    const inicio = Date.now();
    const previa = await this.prisma.verificacionFraude.findUnique({ where: { solicitudId: String(e.solicitudId) } });
    if (previa) return { ...previa, repetida: true }; // idempotencia por solicitud

    if (e.biometria && e.biometria.length !== DIMENSION) {
      throw new BadRequestException(`La biometría debe ser un vector de ${DIMENSION} valores`);
    }
    const documentoHash = e.documento ? hashDocumento(String(e.documento)) : e.documentoHash?.toLowerCase();
    const reglas: string[] = [];
    let similitudMax = 0;
    let coincidencias: { identidadId: number; fuente: string; similitud: number }[] = [];

    if (!documentoHash) {
      reglas.push('SIN_DOCUMENTO');
    } else {
      // 1) Biometría local contra la base de identidades robadas
      const plantilla = e.biometria ?? plantillaDesdeHash(documentoHash);
      const robadas = await this.prisma.identidadRobada.findMany();
      const comparadas = robadas.map((r: { id: number; fuente: string; documentoHash: string; plantillaBiometrica: string }) => ({
        identidadId: r.id,
        fuente: r.fuente,
        documentoIgual: r.documentoHash === documentoHash,
        similitud: redondear(similitudCoseno(plantilla, JSON.parse(descifrar(r.plantillaBiometrica)))),
      }));
      similitudMax = Math.max(0, ...comparadas.map((c) => c.similitud));
      coincidencias = comparadas
        .filter((c) => c.similitud >= UMBRAL_PARCIAL)
        .sort((a, b) => b.similitud - a.similitud)
        .slice(0, 5)
        .map(({ identidadId, fuente, similitud }) => ({ identidadId, fuente, similitud }));
      if (comparadas.some((c) => c.documentoIgual)) reglas.push('DOCUMENTO_REPORTADO');
      if (similitudMax >= UMBRAL_ALTO) reglas.push('BIOMETRIA_IDENTIDAD_ROBADA');
      else if (similitudMax >= UMBRAL_PARCIAL) reglas.push('COINCIDENCIA_BIOMETRICA_PARCIAL');

      // 2) Reglas de velocidad (documento y dispositivo, ventana de 10 min, incluye la actual)
      const desde = new Date(Date.now() - VENTANA_VELOCIDAD_MS);
      const porDoc = 1 + (await this.prisma.verificacionFraude.count({ where: { documentoHash, fecha: { gte: desde } } }));
      if (porDoc >= MAX_SOLICITUDES_VENTANA) reglas.push(`VELOCIDAD_DOCUMENTO (${porDoc} en 10 min)`);
    }
    if (e.dispositivo) {
      const desde = new Date(Date.now() - VENTANA_VELOCIDAD_MS);
      const porDisp =
        1 + (await this.prisma.verificacionFraude.count({ where: { dispositivo: e.dispositivo, fecha: { gte: desde } } }));
      if (porDisp >= MAX_SOLICITUDES_VENTANA) reglas.push(`VELOCIDAD_DISPOSITIVO (${porDisp} en 10 min)`);
    }

    const velocidad = reglas.some((r) => r.startsWith('VELOCIDAD_'));
    const riesgo =
      reglas.includes('DOCUMENTO_REPORTADO') || similitudMax >= UMBRAL_ALTO || (velocidad && similitudMax >= UMBRAL_PARCIAL)
        ? 'ALTO'
        : velocidad || similitudMax >= UMBRAL_PARCIAL || reglas.includes('SIN_DOCUMENTO')
          ? 'MEDIO'
          : 'BAJO';

    let v;
    try {
      v = await this.prisma.verificacionFraude.create({
        data: {
          solicitudId: String(e.solicitudId),
          documentoHash: documentoHash ?? 'SIN_DOCUMENTO',
          dispositivo: e.dispositivo ?? null,
          similitudMax,
          coincidencias,
          reglasActivadas: reglas,
          riesgo,
          duracionMs: Date.now() - inicio,
        },
      });
    } catch (err) {
      if ((err as { code?: string }).code === 'P2002') {
        return { ...(await this.prisma.verificacionFraude.findUnique({ where: { solicitudId: String(e.solicitudId) } })), repetida: true };
      }
      throw err;
    }
    await this.auditar('VERIFICAR', v.solicitudId, { riesgo, similitudMax, reglas, actor });
    // RN-6.3: se publica siempre (también BAJO). RN-6.4: sin plantilla ni documento.
    await this.eventos.publicar('fraude.verificacion.completada', {
      id: v.solicitudId,
      solicitudId: v.solicitudId,
      riesgo,
      similitudMax,
      reglas,
      duracionMs: v.duracionMs,
      fecha: v.fecha.toISOString(),
    });
    if (riesgo !== 'BAJO') this.logger.warn(`Solicitud ${v.solicitudId}: riesgo ${riesgo} [${reglas.join(', ')}]`);
    return v;
  }

  listar(riesgo?: string, limit = 100) {
    return this.prisma.verificacionFraude.findMany({
      where: riesgo ? { riesgo } : {},
      orderBy: { fecha: 'desc' },
      take: limit,
    });
  }

  async detalle(solicitudId: string) {
    const v = await this.prisma.verificacionFraude.findUnique({ where: { solicitudId } });
    if (!v) throw new NotFoundException(`No hay verificación de fraude para la solicitud ${solicitudId}`);
    return v;
  }

  async reportarIdentidad(documento: string, fuente: string, biometria: number[] | undefined, actor: Actor) {
    if (biometria && biometria.length !== DIMENSION) {
      throw new BadRequestException(`La biometría debe ser un vector de ${DIMENSION} valores`);
    }
    const documentoHash = hashDocumento(documento);
    const existe = await this.prisma.identidadRobada.findUnique({ where: { documentoHash } });
    if (existe) throw new ConflictException('Esa identidad ya está reportada como robada');
    const r = await this.prisma.identidadRobada.create({
      data: {
        documentoHash,
        plantillaBiometrica: cifrar(JSON.stringify(biometria ?? plantillaDesdeHash(documentoHash))),
        fuente,
        reportadaPor: actor.usuario,
      },
    });
    await this.auditar('REPORTAR_IDENTIDAD_ROBADA', r.id, { fuente, actor });
    return this.sinPlantilla(r);
  }

  async identidades() {
    const lista = await this.prisma.identidadRobada.findMany({ orderBy: { reportadaEn: 'desc' } });
    return lista.map((r: Record<string, unknown>) => this.sinPlantilla(r));
  }

  /** RN-6.4: la plantilla biométrica jamás se devuelve. */
  private sinPlantilla<T extends Record<string, unknown>>(r: T) {
    const { plantillaBiometrica: _omitida, ...resto } = r;
    return resto;
  }

  private auditar(accion: string, id: number | string, detalle?: object) {
    return this.prisma.auditoria.create({
      data: { accion, entidad: 'Fraude', entidadId: String(id), detalle: (detalle ?? {}) as object },
    });
  }
}

const redondear = (n: number) => Math.round(n * 10000) / 10000;
