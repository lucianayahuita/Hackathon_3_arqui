import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { randomBytes, randomInt } from 'crypto';
import { enmascarar, cifrar } from '../comun/cifrado';
import { EventosService } from '../eventos/eventos.service';
import { PrismaService } from '../prisma/prisma.service';
import { CANALES, Canal, CrearDesembolsoDto, ListarDesembolsosQuery, ActualizarCanalDto } from './dto';

type Actor = { usuario: string; rol: string };

@Injectable()
export class DesembolsosService implements OnModuleInit {
  private readonly logger = new Logger('Desembolsos');

  constructor(private prisma: PrismaService, private eventos: EventosService) {}

  onModuleInit() {
    this.eventos.registrar('creditos.credito.aprobado', (datos) => this.desembolsoAprobado(datos));
  }

  async listar(q: ListarDesembolsosQuery) {
    const lista = await this.prisma.desembolso.findMany({
      where: {
        ...(q.estado ? { estado: q.estado } : {}),
        ...(q.canal ? { canal: q.canal } : {}),
      },
      include: { intentos: true },
      orderBy: { creadoEn: 'desc' },
      take: q.limit ?? 100,
    });
    return lista.map((d) => ({ ...d, destino: enmascarar(d.destino) }));
  }

  async obtener(id: number) {
    const d = await this.prisma.desembolso.findUnique({ where: { id }, include: { intentos: true } });
    if (!d) throw new NotFoundException(`Desembolso ${id} no existe`);
    return { ...d, destino: enmascarar(d.destino) };
  }

  async crear(dto: CrearDesembolsoDto, actor: Actor) {
    const existe = await this.prisma.desembolso.findUnique({ where: { creditoId: dto.creditoId } });
    if (existe) throw new ConflictException(`El crédito ${dto.creditoId} ya tiene un desembolso (#${existe.id}, ${existe.estado}). No se desembolsa dos veces.`);

    const canalSolicitado = dto.canal ?? 'BILLETERA';
    await this.validarCanalHabilitado(canalSolicitado);

    let d;
    try {
      d = await this.prisma.desembolso.create({
        data: {
          creditoId: dto.creditoId,
          beneficiario: dto.beneficiario,
          monto: Math.round(dto.monto * 100) / 100,
          canal: canalSolicitado,
          canalSolicitado,
          destino: cifrar(dto.destino ?? this.destinoSimulado(canalSolicitado)),
          estado: 'PENDIENTE',
          plazoMeses: dto.plazoMeses ?? 12,
          tasa: dto.tasa ?? 24,
        },
      });
    } catch (e) {
      if ((e as { code?: string }).code === 'P2002') {
        const previo = await this.prisma.desembolso.findUnique({ where: { creditoId: dto.creditoId } });
        throw new ConflictException(`El crédito ${dto.creditoId} ya tiene un desembolso (#${previo?.id}, ${previo?.estado}). No se desembolsa dos veces.`);
      }
      throw e;
    }

    await this.auditar('CREAR', d.id, { creditoId: d.creditoId, canal: canalSolicitado, actor });
    const resultado = await this.procesar(d.id, canalSolicitado);
    return { ...resultado, destino: enmascarar(resultado.destino) };
  }

  async reintentar(id: number, canalDto: Canal | undefined, actor: Actor) {
    const d = await this.prisma.desembolso.findUnique({ where: { id } });
    if (!d) throw new NotFoundException(`Desembolso ${id} no existe`);
    if (d.estado === 'COMPLETADO') throw new ConflictException(`El crédito ${d.creditoId} ya fue desembolsado: no se desembolsa dos veces`);
    if (d.estado !== 'FALLIDO') throw new BadRequestException('Solo se puede reintentar un desembolso FALLIDO');

    const canal = canalDto ?? d.canalSolicitado as Canal;
    await this.validarCanalHabilitado(canal);
    await this.prisma.desembolso.update({ where: { id }, data: { estado: 'PENDIENTE', motivoFallo: null } });
    await this.auditar('REINTENTAR', id, { canal, actor });
    const resultado = await this.procesar(id, canal);
    return { ...resultado, destino: enmascarar(resultado.destino) };
  }

  auditoria() {
    return this.prisma.auditoria.findMany({ orderBy: { fecha: 'desc' }, take: 100 });
  }

  listarCanales() {
    return this.prisma.canalConfig.findMany({ orderBy: { canal: 'asc' } });
  }

  async actualizarCanal(canal: Canal, dto: ActualizarCanalDto, actor: Actor) {
    const c = canal.toUpperCase() as Canal;
    if (!CANALES.includes(c)) throw new BadRequestException(`Canal inválido: ${canal}. Use ${CANALES.join(', ')}`);
    const actualizado = await this.prisma.canalConfig.upsert({
      where: { canal: c },
      update: dto,
      create: { canal: c, ...dto },
    });
    await this.auditar('ACTUALIZAR_CANAL', c, { ...dto, actor });
    return actualizado;
  }

  private async desembolsoAprobado(datos: Record<string, unknown>) {
    const creditoId = String(datos.creditoId ?? datos.solicitudId ?? '');
    if (!creditoId) throw new Error('El evento aprobado no incluye creditoId');
    const existe = await this.prisma.desembolso.findUnique({ where: { creditoId } });
    if (existe) return { duplicado: true };

    let canal = CANALES.includes(String(datos.canalPreferido ?? datos.canalDesembolso ?? datos.canal) as Canal)
      ? String(datos.canalPreferido ?? datos.canalDesembolso ?? datos.canal) as Canal
      : 'BILLETERA';
    const config = await this.prisma.canalConfig.findUnique({ where: { canal } });
    if (config && !config.habilitado) {
      const alterno = await this.prisma.canalConfig.findFirst({ where: { habilitado: true }, orderBy: { canal: 'asc' } });
      if (alterno) canal = alterno.canal as Canal;
    }
    await this.crear({
      creditoId,
      beneficiario: String(datos.beneficiario ?? datos.nombreSolicitante ?? 'Beneficiario'),
      monto: Number(datos.monto ?? 0),
      canal,
      destino: String(datos.destino ?? 'SIN-DESTINO'),
      plazoMeses: Number(datos.plazoMeses ?? 12),
      tasa: Number(datos.tasa ?? 24),
    }, { usuario: 'sistema', rol: 'INTERNO' });
    return { duplicado: false };
  }

  private async procesar(id: number, canalInicial: Canal) {
    const d = await this.prisma.desembolso.findUnique({ where: { id } });
    if (!d) throw new NotFoundException(`Desembolso ${id} no existe`);

    const tomado = await this.prisma.desembolso.updateMany({
      where: { id, estado: d.estado },
      data: { estado: 'EN_PROCESO', canal: canalInicial, motivoFallo: null },
    });
    if (tomado.count === 0) throw new ConflictException(`El desembolso ${id} ya está siendo procesado`);

    const alternos = [canalInicial, ...CANALES.filter((c) => c !== canalInicial)] as Canal[];
    for (const canal of alternos) {
      const config = await this.prisma.canalConfig.findUnique({ where: { canal } });
      if (!config?.habilitado) continue;

      for (let intento = 1; intento <= 3; intento++) {
        const inicio = Date.now();
        await this.esperar(config.latenciaMs);
        const fallo = Math.random() * 100 < Number(config.tasaFalloPct);
        const duracionMs = Date.now() - inicio;

        if (!fallo) {
          const completadoEn = new Date();
          const codigoRetiro = canal === 'CORRESPONSAL' ? String(randomInt(0, 100_000_000)).padStart(8, '0') : null;
          const referenciaProveedor = `${{ BILLETERA: 'BIL', CUENTA: 'BCO', CORRESPONSAL: 'COR' }[canal]}-${randomBytes(4).toString('hex').toUpperCase()}`;
          await this.prisma.intentoDesembolso.create({
            data: { desembolsoId: id, canal, resultado: 'OK', detalle: `Intento ${intento}/3: acreditado`, duracionMs },
          });
          const actualizado = await this.prisma.desembolso.update({
            where: { id },
            data: {
              estado: 'COMPLETADO',
              canal,
              completadoEn,
              referenciaProveedor,
              codigoRetiro,
              codigoExpiraEn: canal === 'CORRESPONSAL' ? new Date(completadoEn.getTime() + 72 * 3_600_000) : null,
              motivoFallo: null,
            },
            include: { intentos: true },
          });
          await this.auditar('COMPLETAR', id, { canal, intento, referenciaProveedor });
          await this.eventos.publicar('desembolsos.desembolso.completado', {
            id: actualizado.id,
            desembolsoId: actualizado.id,
            creditoId: actualizado.creditoId,
            beneficiario: actualizado.beneficiario,
            monto: actualizado.monto,
            canal,
            fecha: completadoEn.toISOString(),
            plazoMeses: actualizado.plazoMeses,
            tasa: actualizado.tasa,
          });
          return actualizado;
        }

        await this.prisma.intentoDesembolso.create({
          data: { desembolsoId: id, canal, resultado: 'ERROR', detalle: `Intento ${intento}/3: proveedor no respondió`, duracionMs },
        });
        const backoff = Number(process.env.DESEMBOLSO_BACKOFF_MS ?? 150) * 2 ** (intento - 1);
        await this.esperar(backoff);
      }
    }

    const actualizado = await this.prisma.desembolso.update({
      where: { id },
      data: { estado: 'FALLIDO', motivoFallo: 'Se agotaron los intentos en todos los canales habilitados' },
      include: { intentos: true },
    });
    await this.auditar('FALLAR', id, { motivo: actualizado.motivoFallo });
    await this.eventos.publicar('desembolsos.desembolso.fallido', {
      id: actualizado.id,
      desembolsoId: actualizado.id,
      creditoId: actualizado.creditoId,
      monto: actualizado.monto,
      canal: actualizado.canal,
      motivo: actualizado.motivoFallo,
    });
    return actualizado;
  }

  private async validarCanalHabilitado(canal: Canal) {
    const config = await this.prisma.canalConfig.findUnique({ where: { canal } });
    if (!config?.habilitado) throw new BadRequestException(`El canal ${canal} está deshabilitado`);
  }

  private codigoRetiro() {
    return String(Math.floor(10000000 + Math.random() * 90000000));
  }

  private destinoSimulado(canal: Canal) {
    if (canal === 'BILLETERA') return `7${randomInt(1000000, 9999999)}`;
    if (canal === 'CUENTA') return `1000${randomInt(100000000, 999999999)}`;
    return `CI-${randomInt(1000000, 9999999)}`;
  }

  private esperar(ms: number) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  private auditar(accion: string, id: number | string, detalle?: object) {
    return this.prisma.auditoria.create({
      data: { accion, entidad: 'Desembolso', entidadId: String(id), detalle },
    });
  }
}
