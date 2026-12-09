import { BadRequestException, ConflictException, Injectable, ServiceUnavailableException } from '@nestjs/common';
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

  private presentar<T extends { clienteDoc: string }>(solicitud: T) {
    const { clienteDoc, ...publico } = solicitud;
    return publico;
  }
}
