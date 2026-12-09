import { Module } from '@nestjs/common';
import { RolesGuard } from '../auth/roles.guard';
import { FondosController } from './fondos.controller';
import { FondosService } from './fondos.service';

@Module({
  controllers: [FondosController],
  providers: [FondosService, RolesGuard],
  exports: [FondosService],
})
export class FondosModule {}
