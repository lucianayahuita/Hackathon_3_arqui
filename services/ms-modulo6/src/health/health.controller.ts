import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { EventosService } from '../eventos/eventos.service';
import { PrismaService } from '../prisma/prisma.service';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private prisma: PrismaService, private eventos: EventosService) {}

  @Get()
  @ApiOperation({ summary: 'Estado del servicio, BD y canal de eventos' })
  async health() {
    let db = 'up';
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      db = 'down';
    }
    return {
      status: db === 'up' ? 'ok' : 'degradado',
      servicio: process.env.SERVICE_NAME,
      modulo: process.env.MODULE_KEY,
      db,
      eventos: this.eventos.estado(),
      fecha: new Date().toISOString(),
    };
  }
}
