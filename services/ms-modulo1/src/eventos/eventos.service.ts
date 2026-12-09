import { BadRequestException, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { randomUUID } from 'crypto';
import { Consumer, Kafka, logLevel, Producer } from 'kafkajs';
import { PrismaService } from '../prisma/prisma.service';
import { EventoDto } from './evento.dto';
import { ConsumidorCreditosService } from '../solicitudes/consumidor-creditos.service';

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
  private readonly origen = process.env.MODULE_KEY ?? 'modulo1';
  private readonly topics = lista(process.env.KAFKA_TOPICS_CONSUME);
  private readonly suscriptores = lista(process.env.EVENT_SUBSCRIBERS);
  private producer?: Producer;
  private consumer?: Consumer;
  private kafkaListo = false;
  private cerrando = false;
  private conectando = false;
  private reconexion?: NodeJS.Timeout;

  constructor(private prisma: PrismaService, private creditos: ConsumidorCreditosService) {}

  onModuleInit() {
    if (this.modo !== 'kafka') {
      this.logger.warn('EVENTS_MODE=http → Plan B activo (sin Kafka)');
      return;
    }
    // No se espera: el servicio arranca aunque Redpanda no esté.
    void this.conectarKafka();
  }

  private async conectarKafka() {
    if (this.cerrando || this.conectando) return;
    this.conectando = true;
    const kafka = new Kafka({
      clientId: `ms-${this.origen}`,
      brokers: lista(process.env.KAFKA_BROKERS ?? 'localhost:9092'),
      logLevel: logLevel.NOTHING,
      retry: { retries: 3, initialRetryTime: 500 },
      connectionTimeout: 3000,
    });
    try {
      // Permite arrancar con un broker vacío antes de que existan M2/M6.
      const admin = kafka.admin();
      try {
        await admin.connect();
        await admin.createTopics({ waitForLeaders: true, topics: [...new Set([
          ...this.topics, 'creditos.solicitud.recibida', 'creditos.credito.aprobado',
          'creditos.credito.rechazado', 'creditos.revision.requerida',
        ])].map(topic => ({ topic, numPartitions: 1, replicationFactor: 1 })) });
      } finally {
        await admin.disconnect();
      }
      this.producer = kafka.producer({ allowAutoTopicCreation: true });
      await this.producer.connect();
      if (this.topics.length) {
        this.consumer = kafka.consumer({ groupId: process.env.KAFKA_GROUP_ID ?? `grupo-${this.origen}` });
        this.consumer.on(this.consumer.events.GROUP_JOIN, () => { this.kafkaListo = !this.cerrando; });
        this.consumer.on(this.consumer.events.CRASH, () => {
          this.kafkaListo = false;
          this.programarReconexion();
        });
        await this.consumer.connect();
        await this.consumer.subscribe({ topics: this.topics, fromBeginning: true });
        await this.consumer.run({
          eachMessage: async ({ topic, message }) => {
            try {
              const evento = JSON.parse(message.value?.toString() ?? '{}') as EventoDto;
              if (evento.tipo !== topic) throw new BadRequestException('El tipo del evento no corresponde al topic');
              await this.procesar(evento, 'kafka');
            } catch (e) {
              this.logger.error(`Mensaje inválido: ${(e as Error).message}`);
              throw e; // No confirmar offsets cuando el procesamiento falla.
            }
          },
        });
      }
      if (!this.topics.length) this.kafkaListo = true;
      this.logger.log(`Kafka conectado · consume: [${this.topics.join(', ') || '—'}]`);
    } catch (e) {
      this.kafkaListo = false;
      this.logger.warn(`Kafka no disponible (${(e as Error).message}). Se usará Plan B HTTP.`);
      await Promise.allSettled([this.producer?.disconnect(), this.consumer?.disconnect()]);
      this.programarReconexion();
    } finally {
      this.conectando = false;
    }
  }

  private programarReconexion() {
    if (this.cerrando || this.reconexion) return;
    this.reconexion = setTimeout(async () => {
      this.reconexion = undefined;
      if (this.cerrando) return;
      await Promise.allSettled([this.producer?.disconnect(), this.consumer?.disconnect()]);
      await this.conectarKafka();
    }, 10000);
    this.reconexion.unref();
  }

  async onModuleDestroy() {
    this.cerrando = true;
    this.kafkaListo = false;
    if (this.reconexion) clearTimeout(this.reconexion);
    await Promise.allSettled([this.producer?.disconnect(), this.consumer?.disconnect()]);
  }

  estado() {
    return { modo: this.modo, kafka: this.kafkaListo ? 'up' : 'down', consume: this.topics, planB: this.suscriptores };
  }

  /** Publica un evento de dominio. Nunca lanza: un fallo de mensajería no rompe la operación. */
  async publicar(tipo: string, datos: Record<string, unknown>) {
    const evento: EventoDto = { id: randomUUID(), tipo, origen: this.origen, fecha: new Date().toISOString(), datos };
    if (this.modo === 'kafka' && this.kafkaListo && this.producer) {
      try {
        await this.producer.send({ topic: tipo, messages: [{ key: String(datos.id ?? evento.id), value: JSON.stringify(evento) }] });
        this.logger.log(`→ [kafka] ${tipo}`);
        return { canal: 'kafka' as Canal, evento };
      } catch (e) {
        this.kafkaListo = false;
        this.programarReconexion();
        this.logger.warn(`Fallo Kafka al publicar ${tipo}: ${(e as Error).message} → Plan B`);
      }
    }
    await this.publicarHttp(evento);
    return { canal: 'http' as Canal, evento };
  }

  private async publicarHttp(evento: EventoDto) {
    await Promise.allSettled(
      this.suscriptores.map(async (url) => {
        try {
          const r = await fetch(`${url}/eventos`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(evento),
            signal: AbortSignal.timeout(3000),
          });
          this.logger.log(`→ [http] ${evento.tipo} a ${url} (${r.status})`);
        } catch (e) {
          this.logger.warn(`Plan B: ${url} no respondió (${(e as Error).message})`);
        }
      }),
    );
  }

  /** Punto ÚNICO de consumo (Kafka o HTTP). Idempotente por id de evento. */
  async procesar(evento: EventoDto, canal: Canal) {
    if (validateSync(plainToInstance(EventoDto, evento)).length) {
      throw new BadRequestException('Sobre de evento inválido: requiere id, tipo, origen, fecha válida y datos');
    }
    const resultado = await this.prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${evento.id})::bigint)::text`;
      const ya = await tx.eventoRecibido.findUnique({ where: { id: evento.id } });
      if (ya) return { duplicado: true, publicaciones: [] };
      const publicaciones = await this.creditos.manejar(tx, evento);
      await tx.eventoRecibido.create({
        data: { id: evento.id, tipo: evento.tipo, origen: evento.origen, datos: evento.datos as object, canal },
      });
      return { duplicado: false, publicaciones };
    });
    for (const publicacion of resultado.publicaciones) await this.publicar(publicacion.tipo, publicacion.datos);
    this.logger.log(`← [${canal}] ${evento.tipo} desde ${evento.origen}`);
    return { duplicado: resultado.duplicado };
  }

  ultimos(limit = 20) {
    return this.prisma.eventoRecibido.findMany({ orderBy: { fecha: 'desc' }, take: limit });
  }
}

function lista(v?: string) {
  return (v ?? '').split(',').map((s) => s.trim()).filter(Boolean);
}
