import { BadRequestException, ConflictException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { createCipheriv, randomBytes, randomUUID } from 'crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { EventosService } from '../eventos/eventos.service';
import { CrearSolicitudDto, ListarSolicitudesDto } from './solicitudes.dto';
import { hashEvento } from './hash-evento';
import { cifrarDocumentoEvento } from './documento-evento';

@Injectable()
export class SolicitudesService {
  constructor(private readonly prisma: PrismaService, private readonly eventos: EventosService) {}

  async crear(dto: CrearSolicitudDto, usuario: string, rol: string) {
    if (!dto.documento.trim()) throw new BadRequestException('El documento es obligatorio');
    const canal = rol === 'COMERCIO' ? 'COMERCIO' : dto.canal ?? 'APP';
    if (rol === 'SOLICITANTE' && canal !== 'APP') throw new BadRequestException('El solicitante debe utilizar el canal APP');
    if (canal === 'COMERCIO' && !dto.comercioId?.trim()) throw new BadRequestException('El canal COMERCIO requiere comercioId');
    const clave = process.env.DATOS_CLAVE_HEX;
    if (!clave || !/^[a-fA-F0-9]{64}$/.test(clave)) {
      throw new ServiceUnavailableException('Configure DATOS_CLAVE_HEX con una clave hexadecimal de 32 bytes');
    }
    const iv = randomBytes(12);
    const cifrador = createCipheriv('aes-256-gcm', Buffer.from(clave, 'hex'), iv);
    const cifrado = Buffer.concat([cifrador.update(dto.documento.trim(), 'utf8'), cifrador.final()]);
    const clienteDoc = [iv, cifrador.getAuthTag(), cifrado].map(b => b.toString('base64')).join('.');
    const documentoEvento = cifrarDocumentoEvento(dto.documento.trim(), clave);
    const id = randomUUID();
    const fecha = new Date();
    const datos = {
      id, usuario, clienteDoc, clienteNombre: dto.clienteNombre?.trim() || usuario,
      monto: dto.monto, plazoMeses: dto.plazoMeses, canal,
      comercioId: canal === 'COMERCIO' ? dto.comercioId!.trim() : null,
      estado: 'RECIBIDA', tasa: 0,
    };
    const hash = hashEvento('GENESIS', id, 1, 'SolicitudRecibida', datos, fecha);
    let solicitud;
    try {
      solicitud = await this.prisma.$transaction(async tx => {
        // Serializa las solicitudes del mismo usuario incluso entre instancias.
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${usuario})::bigint)::text`;
        const pendiente = await tx.solicitudVista.findFirst({ where: { usuario, estado: { in: ['RECIBIDA', 'EN_EVALUACION', 'REVISION_MANUAL'] } } });
        if (pendiente) throw new ConflictException('El solicitante ya tiene una solicitud en evaluación');
        await tx.eventoCredito.create({ data: {
          streamId: id, version: 1, tipo: 'SolicitudRecibida', datos, actor: { usuario, rol },
          fecha, hashPrevio: 'GENESIS', hash, firma: '',
        } });
        const vista = await tx.solicitudVista.create({ data: { ...datos, creadoEn: fecha } });
        await tx.auditoria.create({ data: { accion: 'SOLICITUD_RECIBIDA', entidad: 'Solicitud', entidadId: id, detalle: { usuario, rol } } });
        return vista;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
        throw new ConflictException('Solicitud concurrente: vuelva a intentar');
      }
      throw error;
    }
    // El documento no viaja en texto plano; tampoco se incluye el cifrado en la respuesta.
    await this.eventos.publicar('creditos.solicitud.recibida', { id, solicitudId: id, documento: documentoEvento, clienteNombre: datos.clienteNombre, monto: dto.monto, plazoMeses: dto.plazoMeses, canal });
    return this.presentar(solicitud);
  }

  async listar(q: ListarSolicitudesDto, usuario?: string) {
    const solicitudes = await this.prisma.solicitudVista.findMany({
      where: { ...(usuario ? { usuario } : {}), ...(q.estado ? { estado: q.estado } : {}), ...(q.canal ? { canal: q.canal } : {}) },
      orderBy: { creadoEn: 'desc' }, take: q.limit ?? 50,
    });
    return solicitudes.map(s => this.presentar(s));
  }

  async eventosDe(id: string) {
    const eventos = await this.prisma.eventoCredito.findMany({
      where: { streamId: id },
      orderBy: { version: 'asc' },
    });
    if (!eventos.length) throw new NotFoundException(`No se encontraron eventos para la solicitud ${id}`);
    return eventos;
  }

  async resolverRevision(id: string, accion: 'aprobar' | 'rechazar', motivo: string, usuario: string, rol: string) {
    const fecha = new Date();
    const aprobar = accion === 'aprobar';
    const estado = aprobar ? 'APROBADA_MANUAL' : 'RECHAZADA';
    const tipo = aprobar ? 'AprobadaManual' : 'Rechazada';

    const actualizada = await this.prisma.$transaction(async tx => {
      const actual = await tx.solicitudVista.findUnique({ where: { id } });
      if (!actual) throw new NotFoundException(`Solicitud ${id} no encontrada`);
      if (actual.estado !== 'REVISION_MANUAL') {
        throw new BadRequestException(`Solo se pueden resolver solicitudes en REVISION_MANUAL (estado actual: ${actual.estado})`);
      }
      const ultimo = await tx.eventoCredito.findFirst({ where: { streamId: id }, orderBy: { version: 'desc' } });
      const version = (ultimo?.version ?? 0) + 1;
      const hashPrevio = ultimo?.hash ?? 'GENESIS';
      const datos = { estado, motivo: motivo.trim(), monto: actual.monto, tasa: actual.tasa, banda: actual.banda };
      const hash = hashEvento(hashPrevio, id, version, tipo, datos, fecha);

      await tx.eventoCredito.create({
        data: { streamId: id, version, tipo, datos, actor: { usuario, rol }, fecha, hashPrevio, hash, firma: '' },
      });
      const vista = await tx.solicitudVista.update({
        where: { id },
        data: { estado, motivo: motivo.trim(), decididoEn: fecha, tiempoDecisionMs: fecha.getTime() - actual.creadoEn.getTime() },
      });
      await tx.auditoria.create({
        data: { accion: aprobar ? 'REVISION_APROBADA' : 'REVISION_RECHAZADA', entidad: 'Solicitud', entidadId: id, detalle: { usuario, rol, motivo: motivo.trim() } },
      });
      return vista;
    });

    const topic = aprobar ? 'creditos.credito.aprobado' : 'creditos.credito.rechazado';
    await this.eventos.publicar(topic, {
      id: actualizada.id,
      creditoId: actualizada.id,
      clienteNombre: actualizada.clienteNombre,
      monto: actualizada.monto,
      plazoMeses: actualizada.plazoMeses,
      tasa: actualizada.tasa,
      banda: actualizada.banda ?? 'B',
      motivo: actualizada.motivo,
    });
    return this.presentar(actualizada);
  }

  private presentar<T extends { clienteDoc: string }>(solicitud: T) {
    const { clienteDoc, ...publico } = solicitud;
    return publico;
  }
}
