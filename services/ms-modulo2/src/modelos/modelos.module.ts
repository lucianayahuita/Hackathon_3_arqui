import { Module } from '@nestjs/common';
import { RolesGuard } from '../auth/roles.guard';
import { EventosModule } from '../eventos/eventos.module';
import { ModelosController } from './modelos.controller';
import { ModelosService } from './modelos.service';

@Module({ imports: [EventosModule], controllers: [ModelosController], providers: [ModelosService, RolesGuard] })
export class ModelosModule {}
