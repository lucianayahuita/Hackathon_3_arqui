import { Module } from '@nestjs/common';
import { SolicitudesController } from './solicitudes.controller';
import { SolicitudesService } from './solicitudes.service';
import { RolesGuard } from './roles.guard';

@Module({ controllers: [SolicitudesController], providers: [SolicitudesService, RolesGuard] })
export class SolicitudesModule {}
