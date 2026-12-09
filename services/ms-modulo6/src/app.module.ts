import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { RolesGuard } from './comun/roles';
import { EducacionModule } from './educacion/educacion.module';
import { EventosModule } from './eventos/eventos.module';
import { FraudeModule } from './fraude/fraude.module';
import { HealthController } from './health/health.controller';
import { PrismaModule } from './prisma/prisma.module';
import { StatsController } from './stats/stats.controller';

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), PrismaModule, EventosModule, FraudeModule, EducacionModule],
  controllers: [HealthController, StatsController],
  providers: [{ provide: APP_GUARD, useClass: RolesGuard }],
})
export class AppModule {}
