import { Global, Module } from '@nestjs/common';
import { EventosController } from './eventos.controller';
import { EventosService } from './eventos.service';
import { ScoringModule } from '../scoring/scoring.module';

@Global()
@Module({ imports: [ScoringModule], controllers: [EventosController], providers: [EventosService], exports: [EventosService] })
export class EventosModule {}
