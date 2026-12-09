import { BadRequestException, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { randomUUID } from 'crypto';
import { Consumer, Kafka, logLevel, Producer } from 'kafkajs';
import { PrismaService } from '../prisma/prisma.service';
import { EventoDto } from './evento.dto';
import { crearPlan } from '../cobranza/crear-plan';

type Canal = 'kafka' | 'http';

/**
 * Publica y consume eventos.
 * - EVENTS_MODE=kafka: publica en Redpanda; si falla, Plan B → POST /eventos a EVENT_SUBSCRIBERS.
 * - EVENTS_MODE=http : Plan B directo.
 * El consumo (Kafka o POST /eventos) termina SIEMPRE en procesar().
 */
@Injectable()
export class EventosService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('Eventos');
  private readonly modo = (process.env.EVENTS_MODE ?? 'kafka') as Canal;
  private readonly origen = process.env.MODULE_KEY ?? 'modulo4';
  private readonly topics = lista(process.env.KAFKA_TOPICS_CONSUME ?? 'desembolsos.desembolso.completado');
  private readonly suscriptores = lista(process.env.EVENT_SUBSCRIBERS);
  private producer?: Producer;
  private consumer?: Consumer;
  private kafkaListo = false;
  private timer?: NodeJS.Timeout;
  private despachando = false;

  constructor(private prisma: PrismaService) {}

  onModuleInit() {
    this.timer = setInterval(() => { void this.despachar().catch(e => this.logger.error(e.message)); }, 2000);
    this.timer.unref();
    if (this.modo !== 'kafka') {
      this.logger.warn('EVENTS_MODE=http → Plan B activo (sin Kafka)');
      return;
    }
    // No se espera: el servicio arranca aunque Redpanda no esté.
    void this.conectarKafka();
  }

  private async conectarKafka() {
    const kafka = new Kafka({
      clientId: `ms-${this.origen}`,
      brokers: lista(process.env.KAFKA_BROKERS ?? 'localhost:9092'),
      logLevel: logLevel.NOTHING,
      retry: { retries: 3, initialRetryTime: 500 },
      connectionTimeout: 3000,
    });
    try {
      const admin = kafka.admin();
      try {
        await admin.connect();
        await admin.createTopics({ waitForLeaders: true, topics: [...this.topics, 'cobranza.pago.registrado', 'cobranza.cuota.vencida', 'cobranza.credito.reestructurado'].map(topic => ({ topic, numPartitions: 1, replicationFactor: 1 })) });
      } finally { await admin.disconnect(); }
      this.producer = kafka.producer({ allowAutoTopicCreation: true });
      await this.producer.connect();
      if (this.topics.length) {
        this.consumer = kafka.consumer({ groupId: process.env.KAFKA_GROUP_ID ?? `grupo-${this.origen}` });
        this.consumer.on(this.consumer.events.CRASH, () => { this.kafkaListo = false; });
        this.consumer.on(this.consumer.events.GROUP_JOIN, () => { this.kafkaListo = true; });
        await this.consumer.connect();
        await this.consumer.subscribe({ topics: this.topics, fromBeginning: process.env.KAFKA_FROM_BEGINNING !== 'false' });
        await this.consumer.run({
          eachMessage: async ({ message }) => {
            try {
              const evento = JSON.parse(message.value?.toString() ?? '{}') as EventoDto;
              await this.procesar(evento, 'kafka');
            } catch (e) {
              this.logger.error(`Mensaje inválido: ${(e as Error).message}`);
              throw e;
            }
          },
        });
      }
      if (!this.topics.length) this.kafkaListo = true;
      this.logger.log(`Kafka conectado · consume: [${this.topics.join(', ') || '—'}]`);
    } catch (e) {
      this.kafkaListo = false;
      this.logger.warn(`Kafka no disponible (${(e as Error).message}). Se usará Plan B HTTP.`);
    }
  }

  async onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    await Promise.allSettled([this.producer?.disconnect(), this.consumer?.disconnect()]);
  }

  estado() {
    return { modo: this.modo, kafka: this.kafkaListo ? 'up' : 'down', consume: this.topics, planB: this.suscriptores };
  }

  /** Guarda primero en el outbox: los fallos de transporte no pierden pagos. */
  async publicar(tipo: string, datos: Record<string, unknown>) {
    const evento: EventoDto = { id: randomUUID(), tipo, origen: this.origen, fecha: new Date().toISOString(), datos };
    await this.prisma.eventoSalida.create({ data: { id: evento.id, tipo, datos: datos as object } });
    return evento;
  }

  private async enviar(evento: EventoDto) {
    if (this.modo === 'kafka' && this.kafkaListo && this.producer) {
      try {
        await this.producer.send({ topic: evento.tipo, messages: [{ key: String(evento.datos.creditoId ?? evento.id), value: JSON.stringify(evento) }] });
        this.logger.log(`→ [kafka] ${evento.tipo}`);
        return true;
      } catch (e) {
        this.logger.warn(`Fallo Kafka al publicar ${evento.tipo}: ${(e as Error).message} → Plan B`);
      }
    }
    return this.publicarHttp(evento);
  }

  private async publicarHttp(evento: EventoDto) {
    if (!this.suscriptores.length) return false;
    const resultados = await Promise.allSettled(
      this.suscriptores.map(async (url) => {
        try {
          const r = await fetch(`${url}/eventos`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(evento),
            signal: AbortSignal.timeout(3000),
          });
          this.logger.log(`→ [http] ${evento.tipo} a ${url} (${r.status})`);
          return r.ok;
        } catch (e) {
          this.logger.warn(`Plan B: ${url} no respondió (${(e as Error).message})`);
          return false;
        }
      }),
    );
    return resultados.every(r => r.status === 'fulfilled' && r.value);
  }

  async despachar() {
    if (this.despachando) return;
    this.despachando = true;
    try {
      const pendientes = await this.prisma.eventoSalida.findMany({ where: { publicado: false, proximoIntento: { lte: new Date() } }, orderBy: { fecha: 'asc' }, take: 20 });
      for (const pendiente of pendientes) {
        await this.prisma.$transaction(async tx => {
          const bloqueo = await tx.$queryRaw<{ adquirido: boolean }[]>`SELECT pg_try_advisory_xact_lock(hashtext(${`salida:${pendiente.id}`})::bigint) AS adquirido`;
          if (!bloqueo[0]?.adquirido) return;
          const actual = await tx.eventoSalida.findUniqueOrThrow({ where: { id: pendiente.id } });
          if (actual.publicado) return;
          const publicado = await this.enviar({ id: actual.id, tipo: actual.tipo, origen: this.origen, fecha: actual.fecha.toISOString(), datos: actual.datos as Record<string, unknown> });
          await tx.eventoSalida.update({ where: { id: actual.id }, data: { publicado, intentos: { increment: 1 }, proximoIntento: new Date(Date.now() + Math.min(30000, 2000 * (actual.intentos + 1))) } });
        }, { timeout: 20000 });
      }
    } finally { this.despachando = false; }
  }

  /** Punto ÚNICO de consumo (Kafka o HTTP). Idempotente por id de evento. */
  async procesar(evento: EventoDto, canal: Canal) {
    if (validateSync(plainToInstance(EventoDto, evento)).length) throw new BadRequestException('Sobre de evento inválido');
    return this.prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`recibido:${evento.id}`})::bigint)::text`;
      if (await tx.eventoRecibido.findUnique({ where: { id: evento.id } })) return { duplicado: true };
      await crearPlan(tx, evento);
      await tx.eventoRecibido.create({ data: { id: evento.id, tipo: evento.tipo, origen: evento.origen, datos: evento.datos as object, canal } });
      this.logger.log(`← [${canal}] ${evento.tipo} desde ${evento.origen}`);
      return { duplicado: false };
    });
  }

  ultimos(limit = 20) {
    return this.prisma.eventoRecibido.findMany({ orderBy: { fecha: 'desc' }, take: limit });
  }
}

function lista(v?: string) {
  return (v ?? '').split(',').map((s) => s.trim()).filter(Boolean);
}
