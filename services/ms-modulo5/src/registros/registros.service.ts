import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { EventosService } from '../eventos/eventos.service';
import { PrismaService } from '../prisma/prisma.service';
import { ActualizarRegistroDto, CambiarEstadoDto, CrearRegistroDto, ListarRegistrosQuery } from './dto/registro.dto';

const TOPIC = (accion: string) => `${process.env.MODULE_KEY}.registro.${accion}`;

/** Transiciones válidas: la REGLA DE NEGOCIO vive aquí, nunca en el front. */
const TRANSICIONES: Record<string, string[]> = {
  PENDIENTE: ['EN_PROCESO', 'RECHAZADO'],
  EN_PROCESO: ['COMPLETADO', 'RECHAZADO'],
  COMPLETADO: [],
  RECHAZADO: [],
};

@Injectable()
export class RegistrosService {
  constructor(private prisma: PrismaService, private eventos: EventosService) {}

  listar(q: ListarRegistrosQuery) {
    return this.prisma.registro.findMany({
      where: {
        ...(q.incluirInactivos === 'true' ? {} : { activo: true }),
        ...(q.estado ? { estado: q.estado } : {}),
        ...(q.q
          ? { OR: [{ nombre: { contains: q.q, mode: 'insensitive' } }, { codigo: { contains: q.q, mode: 'insensitive' } }] }
          : {}),
      },
      orderBy: { creadoEn: 'desc' },
      take: q.limit ?? 50,
    });
  }

  async obtener(id: number) {
    const r = await this.prisma.registro.findUnique({ where: { id } });
    if (!r) throw new NotFoundException(`Registro ${id} no existe`);
    return r;
  }

  async crear(dto: CrearRegistroDto) {
    const existe = await this.prisma.registro.findUnique({ where: { codigo: dto.codigo } });
    if (existe) throw new ConflictException(`El código ${dto.codigo} ya existe`);
    const r = await this.prisma.registro.create({ data: dto });
    await this.auditar('CREAR', r.id, dto);
    await this.eventos.publicar(TOPIC('creado'), { id: r.id, codigo: r.codigo, estado: r.estado, monto: r.monto });
    return r;
  }

  async actualizar(id: number, dto: ActualizarRegistroDto) {
    await this.obtener(id);
    const r = await this.prisma.registro.update({ where: { id }, data: dto });
    await this.auditar('ACTUALIZAR', id, dto);
    return r;
  }

  async cambiarEstado(id: number, { estado }: CambiarEstadoDto) {
    const actual = await this.obtener(id);
    if (!actual.activo) throw new BadRequestException('No se puede cambiar el estado de un registro dado de baja');
    if (!TRANSICIONES[actual.estado]?.includes(estado)) {
      throw new BadRequestException(`Transición no permitida: ${actual.estado} → ${estado}`);
    }
    const r = await this.prisma.registro.update({ where: { id }, data: { estado } });
    await this.auditar('CAMBIAR_ESTADO', id, { de: actual.estado, a: estado });
    await this.eventos.publicar(TOPIC('estado-cambiado'), { id, codigo: r.codigo, de: actual.estado, a: estado });
    return r;
  }

  /** Baja lógica: nunca DELETE físico. */
  async darDeBaja(id: number) {
    await this.obtener(id);
    const r = await this.prisma.registro.update({ where: { id }, data: { activo: false } });
    await this.auditar('BAJA', id);
    return r;
  }

  auditoria() {
    return this.prisma.auditoria.findMany({ orderBy: { fecha: 'desc' }, take: 100 });
  }

  private auditar(accion: string, id: number, detalle?: object) {
    return this.prisma.auditoria.create({ data: { accion, entidad: 'Registro', entidadId: String(id), detalle } });
  }
}
