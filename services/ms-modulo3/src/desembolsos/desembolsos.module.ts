import { Module } from '@nestjs/common';
import { CanalesController, DesembolsosController } from './desembolsos.controller';
import { DesembolsosService } from './desembolsos.service';

@Module({ controllers: [DesembolsosController, CanalesController], providers: [DesembolsosService] })
export class DesembolsosModule {}
