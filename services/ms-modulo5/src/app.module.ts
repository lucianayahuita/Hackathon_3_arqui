import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { EventosModule } from './eventos/eventos.module';
import { FondosModule } from './fondos/fondos.module';
import { HealthController } from './health/health.controller';
import { PrismaModule } from './prisma/prisma.module';
import { StatsController } from './stats/stats.controller';

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), PrismaModule, FondosModule, EventosModule],
  controllers: [HealthController, StatsController],
})
export class AppModule {}
