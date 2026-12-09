import { Global, Module } from '@nestjs/common';
import { CifradoService } from './cifrado.service';
import { CifradoEventosService } from './cifrado-eventos.service';

@Global()
@Module({ providers: [CifradoService, CifradoEventosService], exports: [CifradoService, CifradoEventosService] })
export class SeguridadModule {}
