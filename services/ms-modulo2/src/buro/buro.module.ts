import { Module } from '@nestjs/common';
import { RolesGuard } from '../auth/roles.guard';
import { BuroController } from './buro.controller';
import { BuroService } from './buro.service';
import { SimuladorBuroService } from './simulador-buro.service';

@Module({
  controllers: [BuroController],
  providers: [BuroService, SimuladorBuroService, RolesGuard],
  exports: [BuroService],
})
export class BuroModule {}
