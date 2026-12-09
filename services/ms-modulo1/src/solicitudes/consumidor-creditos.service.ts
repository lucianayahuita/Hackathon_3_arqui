import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { EventoDto } from '../eventos/evento.dto';
import { decidir, tasaPorBanda } from './decision';
import { hashEvento } from './hash-evento';

export interface PublicacionCredito { tipo: string; datos: Record<string, unknown> }

@Injectable()
export class ConsumidorCreditosService {
  async manejar(tx: Prisma.TransactionClient, evento: EventoDto): Promise<PublicacionCredito[]> {
    const esScore = evento.tipo === 'scoring.score.calculado';
    const esFraude = evento.tipo === 'fraude.verificacion.completada';
    if (!esScore && !esFraude) return [];
    const datos = evento.datos;
    if (typeof datos.solicitudId !== 'string' || !datos.solicitudId.trim()) {
      throw new BadRequestException('El evento requiere solicitudId');
    }
    const id = datos.solicitudId;
    if (esScore) {
      const bandas = ['A', 'B', 'C', 'D'];
      if (typeof datos.score !== 'number' || !Number.isInteger(datos.score) || datos.score < 300 || datos.score > 850 ||
          typeof datos.banda !== 'string' || !bandas.includes(datos.banda) ||
          !Array.isArray(datos.shap) || !datos.entradas || typeof datos.entradas !== 'object' || Array.isArray(datos.entradas) ||
          typeof datos.modeloVersion !== 'string' || !datos.modeloVersion.trim() ||
          !['EN_VIVO', 'CACHE', 'SIN_BURO'].includes(String(datos.fuenteBuro))) {
        throw new BadRequestException('Score inválido: requiere puntaje 300–850, banda, SHAP, entradas, versión y fuente del buró');
      }
      const bandaEsperada = datos.score >= 750 ? 'A' : datos.score >= 650 ? 'B' : datos.score >= 550 ? 'C' : 'D';
      if (datos.banda !== bandaEsperada) throw new BadRequestException('La banda no corresponde al score');
    } else if (!['BAJO', 'MEDIO', 'ALTO'].includes(String(datos.riesgo))) {
      throw new BadRequestException('Riesgo de fraude inválido');
    }

    // Devuelve texto: Prisma no puede deserializar el tipo void del bloqueo.
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${id})::bigint)::text`;
    const solicitud = await tx.solicitudVista.findUnique({ where: { id } });
    if (!solicitud) throw new NotFoundException('La solicitud del evento no existe');
    const pendientes = ['RECIBIDA', 'EN_EVALUACION'];
    if (!pendientes.includes(solicitud.estado)) return [];

    const cambio = esScore
      ? { score: datos.score as number, banda: datos.banda as string, tasa: tasaPorBanda(datos.banda as string) }
      : { riesgoFraude: datos.riesgo as string };
    const actual = { ...solicitud, ...cambio };
    await this.anexar(tx, id, esScore ? 'ScoreCalculado' : 'FraudeVerificado', datos, evento);
    // Puede llegar fraude después del score: recuperar la fuente del buró del stream.
    const ultimoScore = esScore ? datos : (await tx.eventoCredito.findFirst({
      where: { streamId: id, tipo: 'ScoreCalculado' }, orderBy: { version: 'desc' },
    }))?.datos as Record<string, unknown> | undefined;
    const decision = decidir(actual, process.env.FRAUDE_REQUERIDO === 'true', ultimoScore?.fuenteBuro === 'SIN_BURO');
    if (!decision) {
      await tx.solicitudVista.update({ where: { id }, data: { ...cambio, estado: 'EN_EVALUACION' } });
      return [];
    }
    const fecha = new Date();
    const tiempoDecisionMs = Math.max(0, fecha.getTime() - solicitud.creadoEn.getTime());
    const tipo = decision.estado === 'APROBADA_AUTOMATICA' ? 'AprobadaAutomatica'
      : decision.estado === 'REVISION_MANUAL' ? 'EscaladaRevision' : 'Rechazada';
    const resultado = {
      id, solicitudId: id, clienteNombre: solicitud.clienteNombre, monto: solicitud.monto,
      plazoMeses: solicitud.plazoMeses, tasa: actual.tasa, banda: actual.banda,
      estado: decision.estado, motivo: decision.motivo, tiempoDecisionMs,
      canalPreferido: 'BILLETERA',
    };
    await this.anexar(tx, id, tipo, resultado, evento);
    await tx.solicitudVista.update({ where: { id }, data: {
      ...cambio, ...decision, decididoEn: fecha, tiempoDecisionMs,
    } });
    const topic = decision.estado === 'APROBADA_AUTOMATICA' ? 'creditos.credito.aprobado'
      : decision.estado === 'REVISION_MANUAL' ? 'creditos.revision.requerida' : 'creditos.credito.rechazado';
    return [{ tipo: topic, datos: resultado }];
  }

  private async anexar(tx: Prisma.TransactionClient, streamId: string, tipo: string, datos: Record<string, unknown>, evento: EventoDto) {
    const previo = await tx.eventoCredito.findFirst({ where: { streamId }, orderBy: { version: 'desc' } });
    const version = (previo?.version ?? 0) + 1;
    const hashPrevio = previo?.hash ?? 'GENESIS';
    const fecha = new Date();
    const hash = hashEvento(hashPrevio, streamId, version, tipo, datos, fecha);
    await tx.eventoCredito.create({ data: {
      streamId, version, tipo, datos: datos as Prisma.InputJsonObject,
      actor: { usuario: evento.origen, rol: 'SISTEMA' }, fecha, hashPrevio, hash, firma: '',
    } });
  }
}
