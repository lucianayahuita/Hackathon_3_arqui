import { Body, Controller, Get, Header, HttpCode, Post, ServiceUnavailableException, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { BuroService } from './buro.service';
import { SimulacionBuroDto } from './dto/buro.dto';
import { SimuladorBuroService } from './simulador-buro.service';

@ApiTags('buró')
@Controller()
export class BuroController {
  constructor(private buro: BuroService, private simulador: SimuladorBuroService) {}

  @Get('buro/estado')
  @ApiOperation({ summary: 'Estado del circuit breaker, caché y límite de llamadas' })
  estado() { return this.buro.estado(); }

  @Post('buro/simulacion')
  @UseGuards(RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Configura caída y latencia del buró simulado' })
  simular(@Body() dto: SimulacionBuroDto) { return this.simulador.configurar(dto.caido, dto.latenciaMs); }

  @Post('simulador/buro')
  @HttpCode(200)
  @Header('Content-Type', 'text/xml; charset=utf-8')
  @ApiProduces('text/xml')
  @ApiOperation({ summary: 'Endpoint SOAP/XML legado simulado' })
  async soap() {
    try {
      return await this.simulador.responder();
    } catch {
      throw new ServiceUnavailableException('Buró no disponible');
    }
  }
}
