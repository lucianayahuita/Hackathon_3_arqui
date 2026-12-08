import { Global, Module } from '@nestjs/common';
import { EventosController } from './eventos.controller';
import { EventosService } from './eventos.service';
import { ConsumidorCreditosService } from '../solicitudes/consumidor-creditos.service';

@Global()
@Module({ controllers: [EventosController], providers: [EventosService, ConsumidorCreditosService], exports: [EventosService] })
export class EventosModule {}
