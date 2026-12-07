import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('Prisma');

  async onModuleInit() {
    // No bloquea el arranque: si la BD no está, /health lo reporta.
    try {
      await this.$connect();
      this.logger.log('Conectado a la base de datos');
    } catch (e) {
      this.logger.error(`No se pudo conectar a la BD: ${(e as Error).message.split('\n')[0]}`);
    }
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
