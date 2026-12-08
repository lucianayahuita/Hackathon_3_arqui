import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CifradoService } from '../seguridad/cifrado.service';
import { CircuitBreaker } from './circuit-breaker';
import { RateLimiter } from './rate-limiter';
import { RespuestaBuro, SoapClient } from './soap-client';

export interface ResultadoBuro {
  fuente: 'EN_VIVO' | 'CACHE' | 'SIN_BURO';
  penalizacion: number;
  respuesta?: RespuestaBuro;
}

@Injectable()
export class BuroService {
  private readonly circuito = new CircuitBreaker(3, 15_000);
  private readonly rateLimit = new RateLimiter(10, 10);
  private readonly cliente = new SoapClient(process.env.BURO_SOAP_URL ?? 'http://localhost:3002/simulador/buro');
  private cacheHits = 0;
  private consultas = 0;

  constructor(private prisma: PrismaService, private cifrado: CifradoService) {}

  async consultar(documento: string): Promise<ResultadoBuro> {
    this.consultas += 1;
    if (!this.rateLimit.consumir()) return this.desdeCache(documento);
    try {
      const respuesta = await this.circuito.ejecutar(() => this.cliente.consultar(documento));
      const ahora = new Date();
      await this.prisma.cacheBuro.upsert({
        where: { documentoHash: this.cifrado.hash(documento) },
        create: {
          documento: this.cifrado.cifrar(documento),
          documentoHash: this.cifrado.hash(documento),
          respuesta: respuesta as unknown as Prisma.InputJsonValue,
          fecha: ahora,
          expiraEn: new Date(ahora.getTime() + 24 * 60 * 60 * 1000),
        },
        update: {
          respuesta: respuesta as unknown as Prisma.InputJsonValue,
          fecha: ahora,
          expiraEn: new Date(ahora.getTime() + 24 * 60 * 60 * 1000),
        },
      });
      return { fuente: 'EN_VIVO', penalizacion: 0, respuesta };
    } catch {
      return this.desdeCache(documento);
    }
  }

  estado() {
    const circuito = this.circuito.estado();
    const nombres = { CLOSED: 'CERRADO', OPEN: 'ABIERTO', HALF_OPEN: 'SEMIABIERTO' } as const;
    return {
      estado: nombres[circuito.estado],
      fallos: circuito.fallos,
      proximoIntento: circuito.proximoIntento,
      cacheHits: this.cacheHits,
      llamadasPorSegundo: 10 - this.rateLimit.disponibles(),
      cacheHitPct: this.consultas ? Math.round(this.cacheHits * 1000 / this.consultas) / 10 : 0,
    };
  }

  private async desdeCache(documento: string): Promise<ResultadoBuro> {
    const cache = await this.prisma.cacheBuro.findUnique({ where: { documentoHash: this.cifrado.hash(documento) } });
    if (cache && cache.expiraEn > new Date()) {
      this.cacheHits += 1;
      return { fuente: 'CACHE', penalizacion: 0, respuesta: cache.respuesta as unknown as RespuestaBuro };
    }
    return { fuente: 'SIN_BURO', penalizacion: -40 };
  }
}
