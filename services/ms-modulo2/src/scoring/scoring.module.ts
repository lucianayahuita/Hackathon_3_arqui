import { Module } from '@nestjs/common';
import { RolesGuard } from '../auth/roles.guard';
import { ScoringController } from './scoring.controller';
import { ScoringService } from './scoring.service';
import { SesgoController } from './sesgo.controller';
import { BuroModule } from '../buro/buro.module';

@Module({ imports: [BuroModule], controllers: [ScoringController, SesgoController], providers: [ScoringService, RolesGuard], exports: [ScoringService] })
export class ScoringModule {}
