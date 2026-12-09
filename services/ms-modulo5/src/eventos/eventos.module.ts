import { Global, Module } from '@nestjs/common';
import { FondosModule } from '../fondos/fondos.module';
import { EventosController } from './eventos.controller';
import { EventosService } from './eventos.service';

@Global()
@Module({
  imports: [FondosModule],
  controllers: [EventosController],
  providers: [EventosService],
  exports: [EventosService],
})
export class EventosModule {}
