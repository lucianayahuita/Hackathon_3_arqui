import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { EventosModule } from './eventos/eventos.module';
import { HealthController } from './health/health.controller';
import { PrismaModule } from './prisma/prisma.module';
import { SolicitudesModule } from './solicitudes/solicitudes.module';
import { StatsController } from './stats/stats.controller';

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), PrismaModule, EventosModule, SolicitudesModule],
  controllers: [HealthController, StatsController],
})
export class AppModule {}
