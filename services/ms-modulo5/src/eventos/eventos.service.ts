import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { Consumer, Kafka, logLevel, Producer } from 'kafkajs';
import { FondosService } from '../fondos/fondos.service';
import { PrismaService } from '../prisma/prisma.service';
import { EventoDto } from './evento.dto';

type Canal = 'kafka' | 'http';

/**
 * Consume eventos de M1, M3 y M4 para mantener el Read Model CQRS de M5.
 * - EVENTS_MODE=kafka: consume desde Redpanda con fallback Plan B → POST /eventos.
 * - EVENTS_MODE=http : Plan B directo.
 * El consumo (Kafka o POST /eventos) termina SIEMPRE en procesar().
 */
@Injectable()
export class EventosService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('Eventos');
  private readonly modo = (process.env.EVENTS_MODE ?? 'kafka') as Canal;
  private readonly origen = process.env.MODULE_KEY ?? 'modulo5';
  private readonly topics = lista(process.env.KAFKA_TOPICS_CONSUME);
  private readonly suscriptores = lista(process.env.EVENT_SUBSCRIBERS);
  private producer?: Producer;
  private consumer?: Consumer;
  private kafkaListo = false;

  constructor(private prisma: PrismaService, private fondos: FondosService) {}

  onModuleInit() {
    if (this.modo !== 'kafka') {
      this.logger.warn('EVENTS_MODE=http → Plan B activo (sin Kafka)');
      return;
    }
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
      this.producer = kafka.producer({ allowAutoTopicCreation: true });
      await this.producer.connect();
      if (this.topics.length) {
        this.consumer = kafka.consumer({ groupId: `grupo-${this.origen}` });
        await this.consumer.connect();
        await this.consumer.subscribe({ topics: this.topics, fromBeginning: false });
        await this.consumer.run({
          eachMessage: async ({ message }) => {
            try {
              const evento = JSON.parse(message.value?.toString() ?? '{}') as EventoDto;
              await this.procesar(evento, 'kafka');
            } catch (e) {
              this.logger.error(`Mensaje inválido: ${(e as Error).message}`);
            }
          },
        });
      }
      this.kafkaListo = true;
      this.logger.log(`Kafka conectado · consume: [${this.topics.join(', ') || '—'}]`);
    } catch (e) {
      this.kafkaListo = false;
      this.logger.warn(`Kafka no disponible (${(e as Error).message}). Se usará Plan B HTTP.`);
    }
  }

  async onModuleDestroy() {
    await Promise.allSettled([this.producer?.disconnect(), this.consumer?.disconnect()]);
  }

  estado() {
    return { modo: this.modo, kafka: this.kafkaListo ? 'up' : 'down', consume: this.topics, planB: this.suscriptores };
  }

  async publicar(tipo: string, datos: Record<string, unknown>) {
    const evento: EventoDto = { id: randomUUID(), tipo, origen: this.origen, fecha: new Date().toISOString(), datos };
    if (this.modo === 'kafka' && this.kafkaListo && this.producer) {
      try {
        await this.producer.send({ topic: tipo, messages: [{ key: String(datos.id ?? evento.id), value: JSON.stringify(evento) }] });
        this.logger.log(`→ [kafka] ${tipo}`);
        return { canal: 'kafka' as Canal, evento };
      } catch (e) {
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
    const ya = await this.prisma.eventoRecibido.findUnique({ where: { id: evento.id } });
    if (ya) return { duplicado: true };
    await this.prisma.eventoRecibido.create({
      data: { id: evento.id, tipo: evento.tipo, origen: evento.origen, datos: evento.datos as object, canal },
    });
    this.logger.log(`← [${canal}] ${evento.tipo} desde ${evento.origen}`);
    await this.manejar(evento);
    return { duplicado: false };
  }

  private async manejar(evento: EventoDto) {
    const datos = (evento.datos ?? {}) as Record<string, unknown>;
    switch (evento.tipo) {
      case 'creditos.credito.aprobado':
        await this.fondos.registrarCreditoAprobado(datos);
        break;
      case 'desembolsos.desembolso.completado':
        await this.fondos.registrarDesembolsoCompletado(datos);
        break;
      case 'cobranza.pago.registrado':
        await this.fondos.registrarPago(datos);
        break;
      case 'cobranza.cuota.vencida':
        await this.fondos.registrarCuotaVencida(datos);
        break;
      case 'cobranza.credito.reestructurado':
        await this.fondos.registrarReestructuracion(datos);
        break;
      default:
        break;
    }
  }

  ultimos(limit = 20) {
    return this.prisma.eventoRecibido.findMany({ orderBy: { fecha: 'desc' }, take: limit });
  }
}

function lista(v?: string) {
  return (v ?? '').split(',').map((s) => s.trim()).filter(Boolean);
}
