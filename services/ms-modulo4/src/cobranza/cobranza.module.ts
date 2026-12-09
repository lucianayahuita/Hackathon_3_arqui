import { Module } from '@nestjs/common';
import { CobranzaController } from './cobranza.controller';
import { CobranzaService } from './cobranza.service';
import { RolesGuard } from './roles';
@Module({ controllers: [CobranzaController], providers: [CobranzaService, RolesGuard] })
export class CobranzaModule {}
