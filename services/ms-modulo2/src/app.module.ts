import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { EventosModule } from './eventos/eventos.module';
import { HealthController } from './health/health.controller';
import { ModelosModule } from './modelos/modelos.module';
import { PrismaModule } from './prisma/prisma.module';
import { ScoringModule } from './scoring/scoring.module';
import { StatsController } from './stats/stats.controller';
import { SeguridadModule } from './seguridad/seguridad.module';
import { BuroModule } from './buro/buro.module';

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), SeguridadModule, PrismaModule, BuroModule, EventosModule, ScoringModule, ModelosModule],
  controllers: [HealthController, StatsController],
})
export class AppModule {}
