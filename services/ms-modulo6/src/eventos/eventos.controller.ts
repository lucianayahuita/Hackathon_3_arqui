import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { EventoDto } from './evento.dto';
import { EventosService } from './eventos.service';

@ApiTags('eventos')
@Controller('eventos')
export class EventosController {
  constructor(private eventos: EventosService) {}

  @Post()
  @HttpCode(202)
  @ApiOperation({ summary: 'Plan B HTTP: recibe un evento de otro servicio (mismo sobre que Kafka)' })
  recibir(@Body() evento: EventoDto) {
    return this.eventos.procesar(evento, 'http');
  }

  @Get()
  @ApiOperation({ summary: 'Últimos eventos recibidos (evidencia para el informe)' })
  listar() {
    return this.eventos.ultimos();
  }
}
